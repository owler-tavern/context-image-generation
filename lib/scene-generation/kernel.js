import { normalizeGenerationRequest } from './contracts.js';

/**
 * Create the shared generation transaction.
 *
 * Task 4 composes these dependencies from the current production seams:
 * - capture: captureGenerationSnapshot
 * - collectReferences: materializeSnapshotAssets and optional contributors
 * - createPlan: GenerationPlan/message construction currently involving buildMessages
 * - dispatch: the provider-dispatch adapter
 * - coordinate: generationCoordinator.enqueue
 *
 * This module intentionally contains no host/UI knowledge and does not map legacy
 * invocation names into the two ADR-002 sources.
 */
export function createSceneGenerationKernel(dependencies) {
    const {
        capture,
        collectReferences,
        createPlan,
        coordinate,
        coordinateEarly,
        dispatch,
        generationKey,
        createCoordinationPlan = ({ snapshot }) => snapshot?.planInput,
        normalizeError = (error) => error,
        artifactRecovery,
    } = dependencies;

    return Object.freeze({
        async generate(value, { deliver } = {}) {
            try {
                const request = normalizeGenerationRequest(value);
                const snapshot = await capture(request);
                const coordinationPlan = createCoordinationPlan({ snapshot, request });
                let plan;
                let execution;
                const dispatchAndDeliver = async (signal, context = {}) => {
                    execution = context;
                    if (signal?.aborted) throw Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' });
                    const recoveryId = artifactRecovery?.reserve({ snapshot, request, plan, runId:context.runId });
                    let retained = false;
                    const retainArtifact = artifact => {
                        if (artifactRecovery && !retained) { artifactRecovery.retain(recoveryId, artifact); retained = true; }
                    };
                    const dependencyContext = Object.freeze({ signal, runId: context.runId, telemetry: context.telemetry, retainArtifact });
                    try {
                        const artifact = await dispatch(plan, signal, dependencyContext);
                        retainArtifact(artifact);
                        if (typeof deliver === 'function') context.beginCommit?.();
                        const perform = () => typeof deliver === 'function'
                            ? deliver({ artifact: retained ? { ...artifact, __cigRecoveryId: recoveryId } : artifact, plan, request, signal, telemetry: context.telemetry })
                            : undefined;
                        const deliveryResult = artifactRecovery && typeof deliver === 'function'
                            ? await artifactRecovery.deliver(recoveryId, perform, {
                                markIndeterminate: context.markSaveIndeterminate,
                                earlyResult: { deliveryResult: request.destination === 'message' ? false : '', pendingArtifactId: recoveryId },
                            }) : await perform();
                        return { artifact, deliveryResult, stale: deliveryResult === false };
                    } catch (error) {
                        if (artifactRecovery) {
                            if (!retained) artifactRecovery.release(recoveryId);
                            else {
                                artifactRecovery.failed(recoveryId);
                                if (error?.category !== 'cancelled' && error?.code !== 'ABORTED') throw Object.assign(new Error('The generated image is available for recovery.'), { code: 'PENDING_IMAGE_SAVE' });
                            }
                        }
                        throw error;
                    }
                };
                const execute = async (signal, context = {}) => {
                    const dependencyContext = Object.freeze({ signal, runId: context.runId, telemetry: context.telemetry });
                    const references = await collectReferences(snapshot, request, dependencyContext);
                    plan = createPlan({ snapshot, references, request });
                    return dispatchAndDeliver(signal, context);
                };
                let outcome;
                if (typeof coordinateEarly === 'function') {
                    outcome = await coordinateEarly(
                        generationKey(request, snapshot),
                        execute,
                        coordinationPlan,
                        {snapshot,request},
                    );
                } else {
                    // Compatibility path: coordinate(key, run, finalPlan) retains its
                    // established final-plan third argument for external consumers.
                    const references = await collectReferences(snapshot, request);
                    plan = createPlan({ snapshot, references, request });
                    outcome = await coordinate(generationKey(request, snapshot), dispatchAndDeliver, plan);
                }
                return Object.freeze({ artifact: outcome?.artifact, plan, request, telemetry: execution?.telemetry, deliveryResult: outcome?.deliveryResult });
            } catch (error) {
                throw normalizeError(error, 'scene-generation');
            }
        },
    });
}
