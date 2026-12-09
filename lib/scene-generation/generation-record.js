const text = (value, max = 240) => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/gu, ' ').slice(0, max) : '';
const sceneText = (value, max) => typeof value === 'string' ? value.replace(/\r\n?/gu, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/gu, ' ').slice(0, max) : '';
function descriptor(reference) { return { id: text(reference?.id), role: text(reference?.role, 40), label: text(reference?.label), ...(reference?.identityId ? { identityId: text(reference.identityId) } : {}) }; }
/** Durable allowlist only: no credentials, system prompt, chat history or image bytes. */
export function createGenerationRecord(plan, result = {}, artifactId = '', labels = {}) {
    return {
        ...(plan?.originRunId ? {originRunId:text(plan.originRunId)} : {}),
        ...(plan?.originArtifactId ? { originArtifactId: text(plan.originArtifactId) } : {}),
        schema: 1, artifactId: text(artifactId), origin: ['wand','slash','retry','correction'].includes(plan?.invocation) ? plan.invocation : 'wand',
        scene: sceneText(plan?.prompt?.messageContent || plan?.prompt?.sourceMessage, plan?.invocation === 'correction' ? 102400 : 12000),
        provider: { id: text(plan?.resolved?.providerId), label: text(labels.provider || plan?.resolved?.providerId) },
        model: { id: text(plan?.resolved?.modelId), label: text(labels.model || plan?.resolved?.modelDefinition?.label || plan?.resolved?.modelId) },
        dimensions: { requested: { aspectRatio: text(labels.requestedAspectRatio ?? plan?.options?.aspectRatio, 16), imageSize: text(labels.requestedImageSize ?? plan?.options?.imageSize, 32) },
            dispatched: { aspectRatio: text(plan?.options?.aspectRatio, 16), imageSize: text(plan?.options?.imageSize, 32) },
            effective: Number.isInteger(result.width) && result.width > 0 && Number.isInteger(result.height) && result.height > 0 ? { width: result.width, height: result.height } : null },
        result: 'generated',
        references: { used: (plan?.references || []).slice(0,16).map(descriptor), omitted: (plan?.referenceOmissions || []).slice(0,32).map(item => ({ ...descriptor(item.candidate || item), reason: text(item.reason, 80) })) },
    };
}
