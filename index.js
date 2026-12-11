import { createGalleryClearConfirmation } from './lib/ui/gallery-clear-confirmation.js';
import { writeGlobalAvatarPreference } from './lib/legacy-avatar-preference.js';
import { createRequestDetails, projectRequestDetails } from './lib/ui/request-details.js';
import { createReferencePreviewCache } from './lib/scene-generation/reference-previews.js';
import { createCorrectionDialog } from './lib/ui/correction-dialog.js';
import { buildCorrectionPrompt, buildUpdatedScenePrompt } from './lib/scene-generation/correction.js';
import { createReplayStore, createReplayDescriptor, compareReplayDescriptor, fingerprintReplayBytes } from './lib/scene-generation/replay-store.js';
import { createRunPresentation } from './lib/ui/run-presentation.js';
import { projectRunView } from './lib/ui/run-state.js';
import { rememberModelPreferences } from './lib/model-preferences.js';
import { createGenerationRecord } from './lib/scene-generation/generation-record.js';
import { createCatalogRefreshController, catalogRefreshRevision, bumpCatalogAuthRevision, assertCatalogAdmission } from './lib/providers/catalog-refresh.js';
import { convertLegacyProviderToCustom, clearLegacyProviderKey } from './lib/providers/legacy-provider.js';
import { galleryArtifactId } from './lib/gallery/legacy-ownership.js';
import { stageGalleryMutation, stageGalleryRestoration, persistGalleryMutation } from './lib/gallery/transactions.js';
import { scenePendingRecordKey, findScenePendingRecord, queueScenePendingRecord, removeScenePendingRecord } from './lib/scene-generation/scene-pending-records.js';
import { readHostImage } from './lib/scene-generation/host-images.js';
import { createHostImageViews } from './lib/ui/host-image-views.js';
import { createScenePersistenceRetries } from './lib/scene-generation/persistence-retries.js';
import { createDiagnosticLogger } from './lib/ui/diagnostic-logger.js';
import { createTextNotifications } from './lib/ui/text-notifications.js';
import { projectGenerationSettings } from './lib/scene-generation/settings-projection.js';
import { ownValue, isSafeMapKey } from './lib/providers/safe-map.js';
import { createPersistenceFence, createKeyedPersistenceFence } from './lib/scene-generation/persistence-fence.js';
import { createPendingArtifactStore } from './lib/scene-generation/pending-artifacts.js';
import { createSaveRecoveryController } from './lib/scene-generation/save-recovery.js';
import { verifyArtifactReceipt, validateArtifactFilePath, readHostArtifactJson } from './lib/scene-generation/artifact-receipts.js';
import { ARTIFACT_LIMITS } from './lib/providers/artifact-decoder.js';
import { rasterFileExtension } from './lib/providers/raster-image.js';
import { resolveRouteReferenceCapability, withRouteReferenceCapability } from './lib/providers/reference-capability.js';
/**
 * Context Image Generation 🍌
 * Gemini-powered image generation with avatar references and character context
 * Uses SillyTavern's backend to handle Google AI authentication
 * Version 2.5.0
 */

import {
    saveSettingsDebounced,
    saveSettings,
    chat_metadata,
    getRequestHeaders,
    appendMediaToMessage,
    eventSource,
    event_types,
    saveChat,
    saveChatConditional,
    user_avatar,
    getUserAvatar as getAvatarPath,
    name1,
} from '../../../../script.js';

import { getContext, extension_settings } from '../../../extensions.js';
import { getBase64Async, saveBase64AsFile } from '../../../utils.js';
import { power_user } from '../../../power-user.js';
import { oai_settings } from '../../../openai.js';
import { MEDIA_DISPLAY, MEDIA_SOURCE, MEDIA_TYPE, SCROLL_BEHAVIOR } from '../../../constants.js';
import { SlashCommandParser } from '../../../slash-commands/SlashCommandParser.js';
import { SlashCommand } from '../../../slash-commands/SlashCommand.js';
import { ARGUMENT_TYPE, SlashCommandArgument } from '../../../slash-commands/SlashCommandArgument.js';
import { getModelDefinition, getProviderDefinition, resolveAdapterId, resolveProviderRoute, getProviderDefinitions, requiresAdapterRoute } from './lib/providers/registry.js';
import { getCustomCatalogRefreshMessage, projectCustomConnectionEditor, projectCustomConnectionProviderUi, projectProviderControls, projectProviderOptions, projectProviderUi, projectRouteDiagnostics } from './lib/providers/ui-projection.js';
import { mergeProviderModels, mergeFetchedModelEntries, updateLocalModelEntries, mergeCustomDiscoveryModelRecords, mergeDiscoveryModelRecords, getDiscoveryRefreshMessage } from './lib/providers/model-manager.js';
import { getProviderModelEntries, setProviderModelRecords } from './lib/providers/model-record-store.js';
import { cancelModelRefreshUi, createModelSelectorController, setControlBusyState } from './lib/providers/model-selector-ui.js';
import { discoverProviderModels, discoverCustomConnectionModels, createModelDiscoveryCoordinator } from './lib/providers/model-discovery.js';
import { readHostImageModelCompatibility } from './lib/providers/host-compatibility.js';
import { dispatchProviderRoute, promoteCustomConnectionEvidence, promoteCustomModelEvidence } from './lib/providers/dispatch.js';
import { createRunCoordinator } from './lib/generation-coordinator.js';
import { cancelCancellableRuns, listCancellableRunIds } from './lib/generation-controls.js';
import { buildScenePrompt } from './lib/scene-prompt.js';
import { captureWandGenerationInput } from './lib/rp-wand.js';
import { createSceneGenerationKernel } from './lib/scene-generation/kernel.js';
import { createMessageDeliveryAdapter, createPreviewGalleryDeliveryAdapter } from './lib/scene-generation/delivery.js';
import { createProductionGenerationEntrypoints, registerProductionGenerationEntrypoints } from './lib/scene-generation/production-entrypoints.js';
import { buildGenerationKey, getMessageFingerprint, validateMessageTarget } from './lib/rp-target.js';
import { attachNormalizedProviderError, getSafeProviderErrorLogFields, normalizeProviderError, redactLocalDetailsText } from './lib/providers/errors.js';
import { createChatLifecycleEpoch } from './lib/rp-lifecycle.js';
import { createGenerationPlan, mapAspectRatioToImageSize } from './lib/generation-plan.js';
import { inspectGenerationPlan } from './lib/providers/preflight.js';
import { serializeDiagnosticsExport } from './lib/providers/diagnostics.js';
import { migrateProviderSettings } from './lib/providers/settings-migration.js';
import { loadExtensionSettings, persistExtensionSettings, providerSettingsEquivalent, removeRetiredGenerationDeadline, replaceWhenChanged } from './lib/settings-migration-change.js';
import { resolveCustomModelRoute, customModelRouteRevision, connectionRevision, createCustomConnectionId, customCredentialRef, isCurrentCustomDiscoveryCompletion, migrateCustomConnections, nextCustomDiscoveryEvidence, projectCurrentCustomDiscoveryState, removeCustomConnectionFromSettings, selectCustomConnection, upsertCustomConnection, validateCustomConnection } from './lib/providers/custom-connections.js';
import { activateImageConnection, rememberImageModel, projectSetupModels } from './lib/setup-connection-state.js';
import { deriveSetupReadiness, formatSetupRuntimeIssue, normalizeSettingsTab, projectImageSizePreference, projectReferencePreferences, projectSetupTabStatus, resolveInitialSettingsTab } from './lib/settings-ui.js';
import { createImageViewer } from './lib/ui/image-viewer.js';
import { canIncrementallyPrependGalleryItem, createGalleryRenderState, reindexGalleryTileActionTargets } from './lib/gallery-render-state.js';
import { handleImageArrowNavigation, handleImageGesture, scheduleImageArrowConfiguration } from './lib/rp/image-navigation.js';
import { buildGenerationMessages, buildReferenceMessageParts, materializeHostAvatarReferenceAssets } from './lib/rp/reference-message-parts.js';
import { enforcePreviousImagePolicy, projectSelectedReferenceAssets } from './lib/rp/reference-policy.js';
import { POPUP_RESULT, POPUP_TYPE, Popup } from '../../../popup.js';
import { createSceneArtifactMetadata, createSceneStatePending, persistAcceptedSceneState, SCENE_STATE_METADATA_KEY } from './lib/scene-generation/scene-persistence.js';
import { saveGroupChat } from '../../../group-chats.js';
import { compactReferenceReceipt, REFERENCE_RECEIPT_CSS } from './lib/rp/reference-receipt.js';

const extensionName = 'context-image-generation';
const toastr = createTextNotifications(globalThis.toastr);
const debugLog = createDiagnosticLogger({ enabled: () => extension_settings[extensionName]?.debug_logging === true });
const extensionFolderPath = `scripts/extensions/third-party/${extensionName}`;
const defaultSettings = {
    debug_logging: false,
    show_all_models: true,
    provider: 'makersuite',
    model: 'gemini-2.5-flash-image',
    linkapi_key: '',
    provider_keys: {},
    provider_models: {},
    ui_last_settings_tab: 'setup',
    model_discovery: {},
    experimental_model_preflight: {},
    custom_connections: { schema: 1, connections: {}, models: {}, evidence: {}, modelEvidence: {}, confirmations: {} },
    custom_connection_keys: {},
    custom_connection_editor_id: '',
    aspect_ratio: '1:1',
    image_size: '',
    thinking_level: 'auto',
    use_google_search: false,
    use_avatars: false,
    include_descriptions: false,
    use_previous_image: false,
    previous_image_opt_in_version: 1,
    system_instruction: 'You are an image generation assistant. When reference images are provided, they represent the characters in the story. Generate an illustration that depicts the scene described in the prompt while maintaining the art style and appearance of the reference characters. You are not obligated to include both characters - if the scene depicts only one character alone, illustrate them alone. When available, you can use the internet to search for reference pictures and information to improve the accuracy and quality of your generations.',
    gallery: [],
    scene_state_pending: { schema: 1, pending: {} },
};

const MAX_GALLERY_SIZE = 50;
const generationCoordinator = createRunCoordinator({ resourceKey: plan => plan?.persistenceKey || (plan?.target?.chatId ? `chat:${plan.target.chatId}` : null) });
let pendingWandSelection = null;
let lastGenerationPlanInspection = null;
let setupRuntimeIssue = null;
let hostCompatibilityRequest = null;
const hostCompatibilityCache = new Map();
function galleryIsVisible() { return $('#cig_settings_panel_images_cast').prop('hidden') === false; }

function hasRecoveryImages() {
    return (extension_settings[extensionName]?.gallery || []).some(item => item?.sourceMetadata?.attachmentStatus === 'not-attached');
}
const galleryRenderState = createGalleryRenderState({
    isVisible: galleryIsVisible,
    renderAll: () => renderGallery(),
    prependOne: (item) => prependGalleryItem(item),
});
function updateGenerationCancellationControl() {
    const hasCancellableRun = listCancellableRunIds(generationCoordinator.list()).length > 0;
    const cancelControl = $('#cig_cancel_generation');
    if (cancelControl.length) cancelControl.prop('disabled', !hasCancellableRun).toggle(hasCancellableRun);
}

generationCoordinator.subscribe(() => {
    updateGenerationCancellationControl();
});
const replayStore = createReplayStore();
const referencePreviews = createReferencePreviewCache();
const sessionGenerationRecords = new Map();
const safeRunPlanInspections = new Map();
const runOrigins = new Map();
const messageDetailsRows = new Set();
const retryLocks = new Set();
const privateReplayGuards = new WeakMap();
let runClock = null;
let m4Disposed = false;
const runPresentation = createRunPresentation({ document,
    onCancel: id => generationCoordinator.cancel(id),
    onRetry: id => retryGeneration(id),
    onRecapture: id => reviewCurrentMessage(id),
    onSetup: (id, action) => { const origin=runOrigins.get(id);if(!origin)return; $('#cig_settings > .inline-drawer > .inline-drawer-content').show();activateSettingsTab('setup');if(action==='model'){useImageConnection(origin.providerId);$('#cig_model').trigger('focus');}else openConnectionEditor(origin.providerId); document.getElementById('cig_settings')?.scrollIntoView({block:'nearest'}); },
    onSave: id => { const artifactId = runOrigins.get(id)?.artifactId; if (artifactId) return saveRecovery.retry(artifactId, () => persistPendingToGallery(artifactId)).catch(error => showGenerationError(error)); },
    onDetails: id => {
        if (!id.startsWith('message:')) return openRunDetails(id);
        openMessageImageDetails(Number(id.slice(8)));
    },
    onDiagnostics: () => exportDiagnostics(),
    onDownload: id => { const artifactId = runOrigins.get(id)?.artifactId; if (artifactId) downloadPendingArtifact(artifactId); },
});

function activeRunChatKey(context = getContext()) {
    return JSON.stringify([String(context.chatId || ''), context.groupId || null, context.groupId ? null : context.characters?.[context.characterId]?.avatar || null]);
}

// Automatic Gallery reuse requires a resolved character or group namespace.
function galleryOwnershipChatKey(context = getContext()) {
    if (!context.chatId || (!context.groupId && !context.characters?.[context.characterId]?.avatar)) return null;
    return activeRunChatKey(context);
}

function replayReviewError() { return Object.assign(new Error('The saved request changed or expired. Review the current message before generating again.'), { code:'REPLAY_REVIEW_REQUIRED' }); }

function replayConfigurationState() {
    const settings = extension_settings[extensionName];
    const host = captureHostAppearanceContext();
    return JSON.stringify({ route:getSelectedModelRoute(settings), provider:settings.provider, model:settings.model,
        options:[settings.aspect_ratio,settings.image_size,settings.thinking_level,settings.use_google_search,settings.system_instruction,settings.include_descriptions,settings.use_avatars,settings.use_previous_image],
        descriptions:settings.include_descriptions ? getCharacterDescriptions() : null,
        avatars:[host.activeCharacterAvatar,host.personaAvatar,host.groupCharacterAvatars],
    });
}

async function replayDescriptorFor(plan, snapshot) {
    const credentials = privateGenerationCredentials.get(snapshot.settingsSnapshot);
    const references = [];
    for (const reference of plan.references) {
        const asset = plan.referenceAssets[reference.assetId];
        const bytes = Uint8Array.from(atob(asset.data), character => character.charCodeAt(0));
        references.push({ id:reference.id, role:reference.role, assetId:reference.assetId, identityId:reference.identityId,
            mimeType:asset.mimeType, fingerprint:await fingerprintReplayBytes(bytes), source:await fingerprintReplayBytes(JSON.stringify([reference.sourceId || snapshot.previousImageGallery[0]?.id || snapshot.previousImageGallery[0]?.url || '',reference.label || '',asset.mimeType])) });
    }
    return { source:snapshot.replayOriginal?.source || snapshot.request.source,
        scene:plan.prompt.messageContent || plan.prompt.sourceMessage, options:plan.options,
        target:plan.target || {chatId:String(snapshot.recoveryChat.chatId || '')}, references,
        instructionFingerprint:await fingerprintReplayBytes(JSON.stringify([plan.options.systemInstruction,plan.prompt.descriptionText,
            snapshot.settingsSnapshot.aspect_ratio,snapshot.settingsSnapshot.image_size,snapshot.settingsSnapshot.thinking_level,snapshot.settingsSnapshot.use_google_search,
            snapshot.settingsSnapshot.use_avatars,snapshot.settingsSnapshot.use_previous_image,snapshot.settingsSnapshot.include_descriptions])),
        route:{ connectionId:plan.resolved.connectionId,providerId:plan.resolved.providerId,modelId:plan.resolved.modelId,transportId:plan.resolved.transportId,
            revision:await fingerprintReplayBytes(JSON.stringify([snapshot.routeState,credentials.reverseProxy])) },
    };
}

function renderGenerationRuns() {
    if(m4Disposed)return;
    const runs = generationCoordinator.list(), ids = new Set(runs.map(run => run.runId));
    for (const id of runOrigins.keys()) if (!ids.has(id)) { runOrigins.delete(id); runPresentation.remove(id); replayStore.remove(id); }
    let activeVisible = false;
    const groups = new Map(), selectedRuns = new Set(), renderedMessages = new Set();
    const context = getContext();
    const chatKey = activeRunChatKey(context);
    const currentTargets = new Map();
    for (const run of runs) {
        const origin = runOrigins.get(run.runId);
        if (origin?.chatKey !== chatKey || !origin.target || origin.savedToGallery || run.state === 'stale') continue;
        const target = validateMessageTarget({target:origin.target,currentChatId:context.chatId,currentChat:context.chat});
        if (!target.safe) continue;
        currentTargets.set(run.runId, target.message);
        const messageId = origin.target.messageId;
        if (!groups.has(messageId)) groups.set(messageId, []);
        groups.get(messageId).push(run);
    }
    for (const [messageId, group] of groups) {
        const latest = group.at(-1), media = activeMediaForMessage(context.chat?.[messageId])?.item;
        const artifactId = media?.cig_artifact_id || media?.cig_generation_record?.artifactId;
        const active = [...group].reverse().find(run => ['queued','running','cancelling'].includes(run.state));
        const selected = active || (latest.state !== 'completed' ? latest : [...group].reverse().find(run => artifactId && runOrigins.get(run.runId)?.artifactId === artifactId));
        if (selected) selectedRuns.add(selected.runId);
    }
    for (const run of runs) {
        const metadata = runOrigins.get(run.runId);
        if (!metadata || metadata.chatKey !== chatKey) { runPresentation.remove(run.runId); continue; }
        const targetMessage = currentTargets.get(run.runId);
        if (targetMessage && !selectedRuns.has(run.runId)) { runPresentation.remove(run.runId); continue; }
        const pending = metadata.artifactId ? pendingArtifacts.list().find(entry => entry.id === metadata.artifactId && entry.state !== 'reserved') : null;
        const recovery = pending ? {state:pending.state,hasBytes:true} : metadata.savedToGallery ? {state:'saved-to-gallery',hasBytes:false} : null;
        const messageElement = targetMessage ? document.querySelector(`.mes[mesid="${metadata.target.messageId}"]`) : null;
        // Keep feedback inside the message column, after the host-rendered image.
        let parent = messageElement?.querySelector('.mes_block') || messageElement?.querySelector('.mes_text') || null;
        if (!parent) {
            parent = document.getElementById('cig_run_panel');
            if (!parent) { parent = document.createElement('section'); parent.id='cig_run_panel'; parent.setAttribute('aria-label','Image generation runs'); (document.getElementById('chat') || document.getElementById('extensions_settings') || document.body).appendChild(parent); }
        }
        const descriptor = replayStore.peek(run.runId);
        const view = projectRunView({run,metadata:{...metadata,recaptureAvailable:metadata.source==='wand' && Boolean(metadata.target)},replayAvailable:Boolean(descriptor),recovery});
        if (run.state === 'failed' && !descriptor && !recovery && (metadata.hadReplay || metadata.replayUnavailable) && !['authentication','model_unavailable','capacity','input','unsupported_capability','preflight_required'].includes(run.terminal?.error?.category)) { view.reviewRequired=true;view.retryAvailable=false;view.recaptureAvailable=metadata.source==='wand';view.message='Exact Retry is unavailable after reload or expiry. Review the current message to generate a new request.'; }
        if (run.state === 'failed' && metadata.source === 'correction' && !recovery && !view.setupAction) { view.retryAvailable = false; view.reviewRequired = false; view.message += metadata.sceneEdit ? ' Reopen Details and choose Edit scene to send another request, which may incur a charge.' : ' Reopen the original image and choose Adjust to send a new request, which may incur another charge.'; }
        view.detailsAvailable = ['completed','failed','cancelled','stale','save-indeterminate'].includes(run.state)
            && Boolean(runAttachmentForDetails(run, metadata, targetMessage) || runGenerationRecord(run, metadata));
        view.label = redactLocalDetailsText(view.label || metadata.label || '', detailsSecrets(), 240);
        runPresentation.render(view,parent);
        if (messageElement && parent) renderedMessages.add(metadata.target.messageId);
        if (!['completed','failed','cancelled','stale'].includes(run.state)) activeVisible=true;
    }
    // Persisted attachments still have Details after reload, or after their run expires.
    const visibleDetailsRows = new Set();
    for (const messageElement of document.querySelectorAll('.mes[mesid]')) {
        const messageId = Number(messageElement.getAttribute('mesid'));
        if (renderedMessages.has(messageId)) continue;
        const media = activeMediaForMessage(getContext().chat?.[messageId])?.item;
        const parent = messageElement.querySelector('.mes_block') || messageElement.querySelector('.mes_text');
        if (!parent || !isCigOwnedMedia(media)) continue;
        const id = `message:${messageId}`;
        visibleDetailsRows.add(id);
        runPresentation.render({id,state:'completed',label:'Image generation',detailsAvailable:true}, parent);
    }
    for (const id of messageDetailsRows) if (!visibleDetailsRows.has(id)) runPresentation.remove(id);
    messageDetailsRows.clear(); for (const id of visibleDetailsRows) messageDetailsRows.add(id);
    if (activeVisible && !runClock) runClock = setInterval(renderGenerationRuns,1000);
    if (!activeVisible && runClock) { clearInterval(runClock);runClock=null; }
}

async function retryGeneration(id) {
    if (retryLocks.has(id)) return;
    const origin = runOrigins.get(id), run = generationCoordinator.get(id), descriptor = replayStore.get(id);
    if (!origin || origin.chatKey !== activeRunChatKey() || run?.state !== 'failed' || origin.artifactId && pendingArtifacts.list().some(entry => entry.id===origin.artifactId)) return;
    if (!descriptor || origin.reviewRequired) { origin.reviewRequired=true;renderGenerationRuns();return; }
    retryLocks.add(id);
    try {
        await productionGenerationEntrypoints.generateFromRetry({originRunId:id,destination:origin.destination,prompt:descriptor.scene,sender:origin.sender,
            target:origin.target,messageId:origin.target?.messageId,focusText:null,lifecycleEpoch:chatLifecycleEpoch.capture()});
    } catch (error) {
        if (error?.code === 'REPLAY_REVIEW_REQUIRED' || error?.category === 'replay_review') origin.reviewRequired=true;
        else showGenerationError(error);
    } finally { retryLocks.delete(id);renderGenerationRuns(); }
}

async function reviewCurrentMessage(id) {
    if (retryLocks.has(id)) return;
    const origin=runOrigins.get(id);
    if (!origin || origin.source!=='wand' || origin.chatKey!==activeRunChatKey()) return;
    const message=getContext().chat?.[origin.target?.messageId];
    if (!message?.mes) { toastr.info('The original message is no longer available. Generate from a current message instead.','Context Image Generation');return; }
    retryLocks.add(id);
    try {
        const element=$(`.mes[mesid="${origin.target.messageId}"]`);
        const reviewPrompt=String(message.mes),reviewState=replayConfigurationState();
        const input=captureWandGenerationInput({chatId:getContext().chatId,messageId:origin.target.messageId,message,messageElement:element[0],captureSelection:false,sender:origin.sender});
        const cleaned=buildScenePrompt({sourceMessage:reviewPrompt}).messageContent;
        const settings=extension_settings[extensionName];
        const content=$('<div>').text(`Generate from the current message using ${getProviderDefinition(settings.provider)?.label || 'Custom API'} / ${settings.model}? Avatar references: ${settings.use_avatars?'on':'off'}. Previous image: ${settings.use_previous_image?'on':'off'}. This sends a new paid request. Scene: ${cleaned.slice(0,600)}`);
        const popup=new Popup(content,POPUP_TYPE.CONFIRM,null,{okButton:'Generate image',cancelButton:'Cancel'});
        if (await popup.show()!==POPUP_RESULT.AFFIRMATIVE || origin.chatKey!==activeRunChatKey()) return;
        if (reviewState!==replayConfigurationState() || !validateMessageTarget({target:input.target,currentChatId:getContext().chatId,currentChat:getContext().chat}).safe) { toastr.info('The inputs changed while reviewing. Review the current message again.','Context Image Generation');return; }
        await productionGenerationEntrypoints.generateFromWand({prompt:reviewPrompt,sender:origin.sender,messageId:origin.target.messageId,target:input.target,focusText:null,lifecycleEpoch:chatLifecycleEpoch.capture()});
    } catch (error) { showGenerationError(error); }
    finally { retryLocks.delete(id);renderGenerationRuns(); }
}

const pendingArtifacts = createPendingArtifactStore();
const pendingGenerationRecords = new Map();
pendingArtifacts.subscribe(() => { const ids = new Set(pendingArtifacts.list().map(item => item.id)); for (const id of pendingGenerationRecords.keys()) if (!ids.has(id)) pendingGenerationRecords.delete(id); });
const correctionOrigins = new WeakMap();
const artifactChatContexts = new Map();
let previewArtifact = null;
const correctionLocks = new WeakSet();
const galleryClearConfirmation = createGalleryClearConfirmation();
let galleryClearBusy = false;
const requestDetails = createRequestDetails({ readPreviews: id => referencePreviews.get(id), subscribePreviews: listener => referencePreviews.subscribe(listener), onDiagnostics: exportDiagnostics, onGenerateScene: submitUpdatedScene });
const correctionDialog = createCorrectionDialog({ onSubmit: submitCorrection, onGenerateCurrent: generateCurrentForCorrection });
const imageViewer = createImageViewer({ onDetails: (item, opener) => openImageDetails(item.originToken, opener), onAdjust: (item, opener) => openCorrection(item.originToken, opener), read: (item, { signal }) => readHostImage(item.source, { kind: 'gallery', signal }) });
const galleryImageDisposers = new WeakMap();
const galleryImageViews = createHostImageViews({ read: (item, { signal }) => readHostImage(galleryImageSource(item), { kind: 'gallery', signal }) });
const enqueueGalleryWrite = createPersistenceFence();
let uncertainGalleryMutation = null;
const enqueueChatWrite = createKeyedPersistenceFence();
const sceneRetryEntries = new Map();
const sceneStateRetries = createScenePersistenceRetries({
    attempt: attemptPendingSceneState,
    onCapacity: () => toastr.info('Automatic chat-save retry capacity reached. Pending data is kept. Use Retry pending chat saves to retry explicitly.', 'Context Image Generation'),
    onExhausted: () => { debugLog.warn('scene-retry-exhausted'); toastr.info('Chat save confirmation could not finish. Pending data is kept. Use Retry pending chat saves in Troubleshooting to try again.', 'Context Image Generation'); },
});
const saveRecovery = createSaveRecoveryController({
    store: pendingArtifacts,
    onIndeterminate: () => toastr.info('The host has not confirmed the save yet. Your image is kept in Unsaved images; you can download it now.', 'Context Image Generation'),
});
const unsubscribePendingRuns = pendingArtifacts.subscribe(() => { if(!m4Disposed){renderPendingArtifacts();renderGenerationRuns();} });
const unsubscribeRunPresentation = generationCoordinator.subscribe(event => {
    const run=generationCoordinator.get(event.runId);
    if (run && ['completed','failed','stale'].includes(run.state)) replayStore.complete(event.runId);
    renderGenerationRuns();
}, {includeTelemetry:true});
window.addEventListener('pagehide', event => { if (!event.persisted) { m4Disposed=true;unsubscribePendingRuns();unsubscribeRunPresentation();cancelCancellableRuns(generationCoordinator);runPresentation.dispose();replayStore.dispose();runOrigins.clear();retryLocks.clear();if(runClock)clearInterval(runClock); } });
window.addEventListener('beforeunload', event => {
    if (pendingArtifacts.hasRetained()) { event.preventDefault(); event.returnValue = ''; }
});
window.addEventListener('pagehide', event => { if (!event.persisted) { galleryClearConfirmation.dispose(); pendingArtifacts.clear(); galleryImageViews.dispose(); imageViewer.dispose(); correctionDialog.dispose(); requestDetails.dispose(); referencePreviews.dispose(); sessionGenerationRecords.clear(); safeRunPlanInspections.clear(); artifactChatContexts.clear(); previewArtifact = null; } });

window.addEventListener('pagehide', event => { if (!event.persisted) { sceneStateRetries.dispose(); sceneRetryEntries.clear(); } });

function renderPendingArtifacts() {
    const entries = pendingArtifacts.list().filter(entry => entry.state !== 'reserved');
    const region = $('#cig_pending_images').prop('hidden', entries.length === 0);
    const focused = region.find(':focus');
    const focusedId = focused.attr('data-artifact-id');
    const focusedAction = ['save', 'download', 'discard'].find(action => focused.hasClass(`cig_recovery_${action}`));
    const rows = region.find('.cig-pending-list').empty();
    for (const entry of entries) {
        const waiting = entry.state === 'saving' || entry.state === 'save-indeterminate';
        const row = $('<div class="cig-pending-row">').attr('data-artifact-id', entry.id);
        $('<p>').text(waiting ? 'Still saving. You can download the image while confirmation is pending.' : 'This image is kept until you save or discard it.').appendTo(row);
        const actions = $('<div class="cig-pending-actions">').appendTo(row);
        for (const [action, label] of [['save', 'Save again'], ['download', 'Download'], ['discard', 'Discard']]) {
            $('<button type="button" class="menu_button">').addClass(`cig_recovery_${action}`).text(label)
                .attr('data-artifact-id', entry.id).prop('disabled', waiting && action !== 'download').appendTo(actions);
        }
        rows.append(row);
    }
    if (focusedId) {
        const candidates = rows.find('button').filter((_index, node) => node.dataset.artifactId === focusedId);
        const preferred = candidates.filter(`.cig_recovery_${focusedAction}`).filter(':enabled');
        const fallback = candidates.filter('.cig_recovery_download');
        if (preferred.length || fallback.length) (preferred.length ? preferred : fallback).first().trigger('focus');
        else $('#cig_settings [role="tab"][aria-selected="true"]').trigger('focus');
    }
}

function persistArtifactGalleryRecord(id, url, mutate) {
    return enqueueGalleryWrite(async () => {
        mutate?.();
        await saveSettings();
        const receipt = await verifyArtifactReceipt({ kind: 'gallery', id, url, getHeaders: getRequestHeaders });
        if (receipt.status !== 'confirmed') throw new Error('Gallery save is not confirmed.');
    });
}

async function persistPendingToGallery(id) {
    const artifact = pendingArtifacts.getArtifact(id);
    const metadata = pendingArtifacts.getMetadata(id);
    if (!artifact) throw new Error('The recovery image is no longer available.');
    let path = pendingArtifacts.list().find(entry => entry.id === id)?.filePath;
    if (!path) {
        path = validateArtifactFilePath(await saveBase64AsFile(artifact.imageData, extensionName, `cig_${id}`, rasterFileExtension(artifact.mimeType)));
        pendingArtifacts.checkpoint(id, { filePath: path });
    }
    await addToGallery(artifact.imageData, metadata.prompt || '', metadata.target?.messageId ?? null, path, {
        galleryId: id, mimeType: artifact.mimeType, chatId: metadata.chat?.chatId || null, chatKey: metadata.chat?.chatKey || null,
        ...(pendingGenerationRecords.has(id) ? { generationRecord: pendingGenerationRecords.get(id) } : {}),
        attachmentStatus: 'not-attached', reason: 'save-recovery',
    });
    return path;
}

function downloadPendingArtifact(id) {
    const artifact = pendingArtifacts.getArtifact(id);
    if (!artifact) return;
    const bytes = Uint8Array.from(atob(artifact.imageData), character => character.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: artifact.mimeType }));
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = `generated-image.${rasterFileExtension(artifact.mimeType)}`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const modelDiscoveryCoordinator = createModelDiscoveryCoordinator();
let modelDiscoveryUiSequence = 0;
let customConnectionDraftId = '';
let setupEditorProviderId = ''; // Editor selection never chooses the generation destination.
const chatLifecycleEpoch = createChatLifecycleEpoch();

function renderAdvancedPlanInspector() {
    const output = $('#cig_preflight_summary');
    if (!output.length) return;
    if (!lastGenerationPlanInspection) {
        output.text('Generate an image first to inspect the captured plan.').show();
        return;
    }
    output.text(JSON.stringify(lastGenerationPlanInspection, null, 2)).show();
}

function exportDiagnostics() {
    const settings = extension_settings[extensionName] || {};
    const secrets = detailsSecrets();
    const diagnostics = JSON.parse(serializeDiagnosticsExport({ runs: generationCoordinator.list(), discovery: settings.model_discovery, redactText: value => sanitizeDetailsTree(value,secrets) }));
    diagnostics.runs = diagnostics.runs.map(run => {
        const plan = safeRunPlanInspections.get(run.runId);
        return {...run,plan,providerId:plan?.route?.providerId,modelId:plan?.route?.modelId};
    });
    const blob = new Blob([JSON.stringify(sanitizeDetailsTree(diagnostics, detailsSecrets()), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `context-image-generation-diagnostics-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
}

function setBusyState(control, busy, { busyClass = 'generating', busyTitle = 'Working…' } = {}) {
    return setControlBusyState($, control, busy, { busyClass, busyTitle });
}

function showGenerationError(error, operation = 'Image generation') {
    const settings = extension_settings[extensionName] || {};
    const normalized = error?.category && error?.userMessage
        ? error
        : normalizeProviderError(error, {
            providerId: settings.provider || 'unknown',
            modelId: settings.model,
        });
    if (normalized.code === 'MODEL_CATALOG_CAPACITY') { toastr.warning(normalized.userMessage, 'Context Image Generation'); return; }
    if (normalized.category === 'cancelled') {
        toastr.info(normalized.userMessage, 'Context Image Generation');
        return;
    }
    debugLog.error('generation-failed', getSafeProviderErrorLogFields(normalized));
    setSetupRuntimeIssue(normalized, operation);
    toastr.error(normalized.userMessage, 'Context Image Generation');
}

function renderSetupReadiness(settings) {
    const providerId = settings.provider || 'makersuite';
    const discoveryState = getProviderDiscoveryState(settings, providerId);
    const providerUi = projectSelectedProviderUi(settings, providerId, settings.model, {
        localEntries: getProviderModelEntries(settings, providerId),
        discoveryEvidence: discoveryState.evidence,
        discoveryWarning: discoveryState.warning,
    });
    const readiness = deriveSetupReadiness({
        providerUi,
        providerId,
        modelId: settings.model,
        apiKey: getProviderApiKey(settings, providerId),
        route: getSelectedModelRoute(settings),
    });
    $('#cig_setup_status').text(`${providerUi?.label || providerId}${settings.model ? ` · ${settings.model}` : ''}: ${readiness.label}`).attr('data-cig-readiness', readiness.state);
    const action = { 'needs-key': 'Add key', 'needs-model': 'Choose model', 'needs-method': 'Choose generation method', 'needs-provider': 'Add connection', unavailable: 'Choose connection' }[readiness.state];
    $('#cig_setup_fix').text(action || '').prop('hidden', !action).attr('data-readiness', readiness.state);
    renderSetupTabStatus(readiness);
}

function renderSetupTabStatus(readiness) {
    const status = projectSetupTabStatus(readiness, setupRuntimeIssue);
    const $tab = $('#cig_settings_tab_setup');
    const $badge = $('#cig_setup_tab_status');
    $tab
        .attr('aria-label', status.accessibleLabel)
        .attr('data-cig-status', status.state)
        .toggleClass('cig-has-issue', status.state === 'issue');
    $badge.prop('hidden', !status.text);
    $badge.find('i').attr('class', status.icon ? `fa-solid ${status.icon}` : 'fa-solid');
    $badge.find('span').text(status.text);
}

function renderSetupRuntimeIssue() {
    const $issue = $('#cig_setup_issue');
    $issue.text(setupRuntimeIssue || '').toggle(Boolean(setupRuntimeIssue));
    const latest = generationCoordinator.list().filter(run => runOrigins.get(run.runId)?.chatKey === activeRunChatKey()).at(-1);
    const artifactId = latest && runOrigins.get(latest.runId)?.artifactId;
    const hasDetails = artifactId && (sessionGenerationRecords.has(artifactId) || pendingGenerationRecords.has(artifactId));
    $('#cig_setup_issue_diagnostics').prop('hidden', !setupRuntimeIssue || Boolean(hasDetails));
    renderSetupReadiness(extension_settings[extensionName] || {});
}

function setSetupRuntimeIssue(error, context) {
    const settings = extension_settings[extensionName] || {};
    const normalized = error?.userMessage
        ? error
        : normalizeProviderError(error, {
                providerId: settings.provider || 'unknown',
                modelId: settings.model,
            });
    setupRuntimeIssue = formatSetupRuntimeIssue({ context, userMessage: normalized.userMessage });
    renderSetupRuntimeIssue();
}

function clearSetupRuntimeIssue() {
    setupRuntimeIssue = null;
    renderSetupRuntimeIssue();
}

function getProviderApiKey(settings, providerId) {
    const customConnection = getCustomConnection(settings, providerId);
    if (customConnection) return getCustomConnectionKey(settings, customConnection);
    const key = ownValue(ownValue(settings, 'provider_keys'), providerId);
    if (typeof key === 'string') return key;
    return providerId === 'linkapi' ? settings.linkapi_key || '' : '';
}

function setProviderApiKey(settings, providerId, value) {
    if (getProviderApiKey(settings, providerId) !== value) { bumpCatalogAuthRevision(settings, providerId); catalogRefresh.cancel(providerId); }
    if (!isSafeMapKey(providerId)) return;
    if (!Object.hasOwn(settings, 'provider_keys') || !settings.provider_keys || typeof settings.provider_keys !== 'object' || Array.isArray(settings.provider_keys)) settings.provider_keys = {};
    settings.provider_keys[providerId] = value;
    if (providerId === 'linkapi') { settings.linkapi_key = value; settings.provider_keys.linkapi = value; }
}

function getCustomConnectionStore(settings) {
    return migrateCustomConnections(ownValue(settings, 'custom_connections'));
}

function getCustomConnection(settings, connectionId = settings?.provider) {
    return ownValue(getCustomConnectionStore(settings).connections, connectionId);
}

function getCustomConnectionKey(settings, connection) {
    if (!connection?.credentialRef) return '';
    const key = ownValue(ownValue(settings, 'custom_connection_keys'), connection.credentialRef);
    return typeof key === 'string' ? key : '';
}

function projectSelectedProviderUi(settings, providerId = settings?.provider || 'makersuite', modelId = settings?.model, options = {}) {
    const connection = getCustomConnection(settings, providerId);
    if (connection) return projectCustomConnectionProviderUi(connection, modelId, {
        ...options,
        credentialConfigured: Boolean(getCustomConnectionKey(settings, connection)),
    });
    return projectProviderUi(providerId, modelId, options);
}

function getSelectedModelRoute(settings, modelId = settings.model) {
    const providerId = settings.provider || 'makersuite';
    const localModel = getProviderModelEntries(settings, providerId).find((entry) => entry.id === modelId);
    const custom = getCustomConnection(settings, providerId);
    if (custom) {
        const route = resolveCustomModelRoute(custom, localModel);
        return { providerId, modelId, model: localModel, transportId: route?.transportId || '', routeEvidence: localModel?.routeEvidence, ...route };
    }
    let providerRoute = resolveProviderRoute(providerId, modelId);
    if (!providerRoute.model && (localModel?.transportId || localModel?.transport)) {
        providerRoute = { ...providerRoute, model: { id: modelId, ...cloneSnapshot(localModel) }, transport: localModel.transportId || localModel.transport };
    }
    return {
        providerId,
        modelId,
        model: providerRoute.model,
        transportId: providerRoute.model?.transportId || providerRoute.model?.transport || providerRoute.transport || '',
    };
}



function getSelectedReferenceCapability(settings) {
    const route = getSelectedModelRoute(settings);
    return resolveRouteReferenceCapability(route);
}

function getProviderDiscoveryState(settings, providerId) {
    const custom = getCustomConnectionStore(settings);
    if (ownValue(custom.connections, providerId)) {
        const evidence = ownValue(custom.evidence, providerId);
        const states = ownValue(settings, 'model_discovery');
        const customStoredState = states && typeof states === 'object' && !Array.isArray(states) ? ownValue(states, providerId) : undefined;
        const currentDiscovery = projectCurrentCustomDiscoveryState(ownValue(custom.connections, providerId), customStoredState);
        return evidence ? { evidence: {
            kind: 'openai-list', source: 'custom connection /models endpoint', observedAt: evidence.observedAt,
            retryCount: 0, connectionId: providerId, revision: evidence.revision,
            returnedCount: currentDiscovery.evidence?.returnedCount || 0,
            acceptedCount: currentDiscovery.evidence?.acceptedCount || 0,
            unresolvedCount: currentDiscovery.evidence?.unresolvedCount || 0,
            rejectedCount: currentDiscovery.evidence?.rejectedCount || 0,
        }, ...(currentDiscovery.warning ? { warning: currentDiscovery.warning } : {}) } : currentDiscovery;
    }
    const states = ownValue(settings, 'model_discovery');
    return states && typeof states === 'object' && !Array.isArray(states) && ownValue(states, providerId) && typeof ownValue(states, providerId) === 'object'
        ? ownValue(states, providerId)
        : {};
}

function setProviderDiscoveryState(settings, providerId, result) {
    if (!isSafeMapKey(providerId)) return;
    if (!Object.hasOwn(settings, 'model_discovery') || !settings.model_discovery || typeof settings.model_discovery !== 'object' || Array.isArray(settings.model_discovery)) settings.model_discovery = {};
    settings.model_discovery[providerId] = {
        evidence: result?.evidence && {
            kind: result.evidence.kind,
            source: result.evidence.source,
            observedAt: result.evidence.observedAt,
            retryCount: result.evidence.retryCount,
            returnedCount: result.evidence.returnedCount,
            acceptedCount: result.evidence.acceptedCount,
            unresolvedCount: result.evidence.unresolvedCount,
            rejectedCount: result.evidence.rejectedCount,
            connectionId: result.evidence.connectionId,
            revision: result.evidence.revision,
        },
        ...(result?.warning ? { warning: { code: result.warning.code } } : {}),
    };
    const custom = getCustomConnectionStore(settings);
    if (ownValue(custom.connections, providerId)) {
        const catalogSucceeded = !result?.warning || result.warning.code === 'DISCOVERY_EMPTY';
        const nextEvidence = catalogSucceeded ? nextCustomDiscoveryEvidence({
            connection: ownValue(custom.connections, providerId),
            currentEvidence: ownValue(custom.evidence, providerId),
            observedAt: result?.evidence?.observedAt || new Date().toISOString(),
        }) : undefined;
        settings.custom_connections = migrateCustomConnections({
            ...custom,
            evidence: nextEvidence ? { ...custom.evidence, [providerId]: nextEvidence } : custom.evidence,
        });
        return;
    }
}

function cancelModelDiscovery(providerId) {
    catalogRefresh.cancel(providerId);
    modelDiscoveryUiSequence += 1;
    return cancelModelRefreshUi($, {
        providerId,
        cancelDiscovery: (id) => modelDiscoveryCoordinator.cancel(id),
    });
}

// --- LinkAPI ChatGPT (gpt-image) helpers (pure, text-prompt only) ---

const catalogRefresh = createCatalogRefreshController();
async function fetchManagedProviderModels({ automatic = false } = {}) {
    const settings = extension_settings[extensionName];
    const providerId = settings.provider || 'makersuite';
    const custom = getCustomConnection(settings, providerId);
    const provider = getProviderDefinition(providerId);
    if ((!custom && !provider) || custom?.enabled === false) return;
    const key = getProviderApiKey(settings, providerId);
    $('#cig_catalog_status').text('Saved model list available.');
    $('#cig_settings').attr('data-cig-catalog-pending', 'true');
    const requiresKey = custom ? (custom.catalogAuth ? custom.catalogAuth !== 'none' : Boolean(custom.credentialRef)) : Boolean(provider.credentialKey);
    if (requiresKey && !key) { $('#cig_settings').attr('data-cig-catalog-pending', 'false'); return; }
    const revisionFor = current => catalogRefreshRevision(custom ? connectionRevision(getCustomConnection(current, providerId)) : providerId, ownValue(current.catalog_auth_revisions, providerId));
    const revision = revisionFor(settings);
    const current = () => (extension_settings[extensionName].provider || 'makersuite') === providerId && revisionFor(extension_settings[extensionName]) === revision;
    if (!automatic) setBusyState($('#cig_model_refresh'), true, { busyTitle: 'Refreshing models…' });
    try {
        const outcome = await catalogRefresh.refresh({ connectionId: providerId, revision, state: ownValue(settings.catalog_refresh, providerId), force: !automatic, isCurrent: current,
            discover: signal => custom ? discoverCustomConnectionModels({ connection: custom, credential: key,
                authPreset: custom.catalogAuth || (custom.credentialRef ? (custom.protocol === 'gemini-compatible' ? 'gemini-api-key' : 'bearer') : 'none'),
                existingEvidence: getCustomConnectionStore(settings).evidence[providerId], savedModels: getProviderModelEntries(settings, providerId), fetchImpl: fetch, signal })
                : discoverProviderModels({ providerId, apiKey: key, fetchImpl: fetch, getRequestHeaders, signal }),
            commit: ({ result, state }) => {
                const active = extension_settings[extensionName];
                if (!result.warning) {
                    const existing = getProviderModelEntries(active, providerId);
                    let merged = custom ? mergeCustomDiscoveryModelRecords(existing, result, custom) : mergeDiscoveryModelRecords(existing, result, providerId);
                    // Partial catalogs must never prune last-good, manual or selected entries.
                    const ids = new Set(merged.map(model => model.id));
                    merged = [...merged, ...existing.filter(model => !ids.has(model.id))];
                    assertCatalogAdmission(existing, merged);
                    setProviderModelRecords(active, providerId, merged);
                    setProviderDiscoveryState(active, providerId, result);
                }
                active.catalog_refresh = { ...active.catalog_refresh, [providerId]: state };
                saveSettingsDebounced();
            },
        });
        if (!current()) return;
        if (outcome.result?.warning && !automatic) toastr.info(outcome.result.warning.userMessage || 'The saved model list was kept.', 'Context Image Generation');
        if (outcome.status === 'refreshed') {
            const partial = ['makersuite', 'openrouter'].includes(providerId) || outcome.result.evidence?.partial === true || outcome.result.evidence?.completeness === 'partial';
            $('#cig_catalog_status').text(partial ? 'Models updated. This host may return a partial list.' : 'Models updated; your selection is unchanged.');
        } else if (outcome.status === 'manual-only') $('#cig_catalog_status').text('This connection does not offer a model catalog. Add a model ID in Advanced.');
        else if (outcome.status === 'failed') $('#cig_catalog_status').text('Could not update models. Your saved list and selected model were kept.');
        if (outcome.status === 'refreshed') {
            if (document.activeElement === document.getElementById('cig_model')) $('#cig_model').one('blur.cigCatalog', updateModelDropdown);
            else updateModelDropdown();
            renderModelManager();
        }
    } catch { if (!automatic) toastr.info('Could not update models. Your saved list was kept.', 'Context Image Generation'); }
    finally { $('#cig_settings').attr('data-cig-catalog-pending', 'false'); if (!automatic) setBusyState($('#cig_model_refresh'), false); }
}

function emptyCustomConnectionDraft() {
    const id = createCustomConnectionId();
    return {
        schema: 1,
        id,
        label: '',
        protocol: 'openai-images',
        baseUrl: '',
        modelsPath: '/v1/models',
        generationPath: '/v1/images/generations',
        credentialRef: customCredentialRef(id),
        enabled: true,
    };
}

function selectedCustomConnection(settings) {
    const store = getCustomConnectionStore(settings);
    const selectedId = settings.custom_connection_editor_id || customConnectionDraftId;
    return selectCustomConnection(store, selectedId);
}

function renderCustomConnectionEditor() {
    if (!renderConnectionEditorMode()) return;
    const settings = extension_settings[extensionName] || {};
    const store = getCustomConnectionStore(settings);
    let connection = selectedCustomConnection(settings);
    if (!connection) {
        if (!customConnectionDraftId) customConnectionDraftId = createCustomConnectionId();
        connection = { ...emptyCustomConnectionDraft(), id: customConnectionDraftId, credentialRef: customCredentialRef(customConnectionDraftId) };
    } else {
        customConnectionDraftId = connection.id;
        settings.custom_connection_editor_id = connection.id;
    }
    const $list = $('#cig_custom_connection_list').empty();
    for (const saved of Object.values(store.connections)) $list.append($('<option>').val(saved.id).text(saved.label));
    $list.val(store.connections[connection.id] ? connection.id : '');
    const key = getCustomConnectionKey(settings, connection);
    const editor = validateCustomConnection(connection).valid
        ? projectCustomConnectionEditor(connection, { credentialConfigured: Boolean(key), evidence: store.evidence[connection.id] })
        : null;
    $('#cig_custom_connection_label').val(connection.label || '');
    const protocol = connection.protocol === 'gemini-compatible' ? 'gemini-compatible' : 'openai-images';
    $('#cig_custom_connection_protocol').val(protocol);
    $('#cig_custom_connection_base_url').val(connection.baseUrl || '');
    $('#cig_custom_connection_models_path').val(connection.modelsPath || '/v1/models');
    $('#cig_custom_connection_generation_path').val(connection.generationPath || '/v1/images/generations').toggle(protocol === 'openai-images');
    $('#cig_custom_connection_generation_path_label').toggle(protocol === 'openai-images');
    $('#cig_custom_connection_auth').val(connection.catalogAuth || (connection.credentialRef ? (protocol === 'gemini-compatible' ? 'gemini-api-key' : 'bearer') : 'none'));
    $('#cig_custom_connection_key').val('').prop('disabled', false)
        .attr('placeholder', key ? 'Saved key (enter to replace)' : 'Enter API key');
    $('#cig_custom_connection_clear_key').prop('checked', false);
    $('#cig_custom_connection_save').val(connection.id === settings.provider ? 'Save changes to active connection' : 'Save connection');
    $('#cig_custom_connection_enabled').prop('checked', connection.enabled !== false);
    $('#cig_custom_connection_dual').prop('checked', Boolean(connection.generationMethods));
    $('#cig_custom_connection_gemini_url').val(connection.generationMethods?.['gemini-compatible']?.baseUrl || connection.baseUrl || '');
    $('#cig_custom_connection_images_url').val(connection.generationMethods?.['openai-images']?.baseUrl || connection.baseUrl || '');
    $('#cig_custom_connection_generation_path').val(connection.generationMethods?.['openai-images']?.generationPath || connection.generationPath || '/v1/images/generations');
    renderCustomMethodFields();
    $('#cig_custom_connection_use').prop('disabled', !store.connections[connection.id] || connection.enabled === false);
    $('#cig_custom_connection_status').text(editor ? editor.status.label : 'Not saved');
    $('#cig_custom_connection_delete').prop('disabled', !store.connections[connection.id]);
    $('#cig_custom_connection_test').prop('disabled', !store.connections[connection.id]);
    const localWarning = editor?.localInsecure ? 'Local HTTP connections are not encrypted. Use this only for a trusted service on this device.' : '';
    $('#cig_custom_connection_local_warning').text(localWarning).prop('hidden', !editor?.localInsecure).toggle(Boolean(editor?.localInsecure));
    const firstRequestWarning = editor?.status?.firstRequestWarning || '';
    $('#cig_custom_connection_first_request_warning').text(firstRequestWarning).prop('hidden', !firstRequestWarning).toggle(Boolean(firstRequestWarning));
    const selectedModel = store.models[connection.id]?.find((model) => model.id === settings.connection_models?.[connection.id]);
    const routeEvidence = selectedModel?.routeEvidence || (store.evidence[connection.id] ? {
        ...store.evidence[connection.id],
        source: store.evidence[connection.id].state === 'verified' ? 'sanitized-probe' : 'user-configured-protocol',
    } : undefined);
    const discoveryEvidence = getProviderDiscoveryState(settings, connection.id).evidence;
    const diagnostics = editor ? projectRouteDiagnostics({
        label: editor.label,
        protocol: editor.protocol.value,
        transportId: selectedModel?.transportId || (editor.protocol.value === 'gemini-compatible' ? 'sillytavern-gemini-proxy' : 'openai-images'),
        endpointClass: selectedModel?.endpointClass || (editor.protocol.value === 'gemini-compatible' ? 'custom-gemini-proxy' : 'custom-openai-images'),
        originClass: editor.localInsecure ? 'local-loopback' : 'secure-remote',
        modelId: selectedModel?.id,
        imageCapability: selectedModel?.capabilities?.imageGeneration,
        routeEvidence,
        discoveryEvidence,
    }) : null;
    $('#cig_custom_connection_route_summary').text(diagnostics
        ? `${diagnostics.label} · ${diagnostics.evidence.state} route · ${diagnostics.catalog.returned} returned / ${diagnostics.catalog.accepted} accepted / ${diagnostics.catalog.unresolved} unresolved / ${diagnostics.catalog.rejected} rejected`
        : 'Save a valid connection to inspect its route.');
    const previewLines = editor && diagnostics ? [
        `Connection: ${diagnostics.label}`,
        `Protocol: ${diagnostics.protocol}`,
        `Transport: ${diagnostics.transport}`,
        `Endpoint class: ${diagnostics.endpointClass}`,
        `Origin class: ${diagnostics.originClass}`,
        'Catalog request: GET expected catalog path',
        'Generation request: POST configured endpoint class',
        `Model: ${diagnostics.model.id}`,
        `Image capability: ${diagnostics.model.imageCapability}`,
        `Route evidence: ${diagnostics.evidence.state} (${diagnostics.evidence.source})`,
        ...(diagnostics.evidence.observedAt ? [`Observed: ${diagnostics.evidence.observedAt}`] : []),
        `Catalog counts: ${diagnostics.catalog.returned} returned, ${diagnostics.catalog.accepted} accepted, ${diagnostics.catalog.unresolved} unresolved, ${diagnostics.catalog.rejected} rejected`,
    ] : ['Save a valid origin and paths to preview the route.'];
    $('#cig_custom_connection_preview').text(previewLines.join('\n'));
}

function renderCustomMethodFields() {
    const gemini = $('#cig_custom_connection_protocol').val() === 'gemini-compatible';
    const dual = $('#cig_custom_connection_dual').prop('checked');
    $('#cig_custom_connection_generation_path, #cig_custom_connection_generation_path_label').toggle(!gemini || dual);
    $('#cig_custom_connection_gemini_url, label[for="cig_custom_connection_gemini_url"], #cig_custom_connection_images_url, label[for="cig_custom_connection_images_url"]').toggle(Boolean(dual));
}

function readCustomConnectionDraft() {
    const settings = extension_settings[extensionName] || {};
    const existing = selectedCustomConnection(settings);
    const id = existing?.id || customConnectionDraftId || createCustomConnectionId();
    const protocol = $('#cig_custom_connection_protocol').val() === 'gemini-compatible' ? 'gemini-compatible' : 'openai-images';
    const authPreset = $('#cig_custom_connection_auth').val() || 'bearer';
    return {
        schema: 1,
        id,
        label: String($('#cig_custom_connection_label').val() || ''),
        protocol,
        baseUrl: String($('#cig_custom_connection_base_url').val() || ''),
        modelsPath: String($('#cig_custom_connection_models_path').val() || '/v1/models'),
        ...(protocol === 'openai-images' ? { generationPath: String($('#cig_custom_connection_generation_path').val() || '/v1/images/generations') } : {}),
        catalogAuth: authPreset,
        credentialRef: $('#cig_custom_connection_clear_key').prop('checked') ? null : (authPreset !== 'none' || existing?.credentialRef || String($('#cig_custom_connection_key').val() || '') ? customCredentialRef(id) : null),
        enabled: $('#cig_custom_connection_enabled').prop('checked') !== false,
        ...($('#cig_custom_connection_dual').prop('checked') ? { generationMethods: {
            'openai-images': { baseUrl: String($('#cig_custom_connection_images_url').val() || $('#cig_custom_connection_base_url').val()), generationPath: String($('#cig_custom_connection_generation_path').val() || '/v1/images/generations') },
            'gemini-compatible': { baseUrl: String($('#cig_custom_connection_gemini_url').val() || $('#cig_custom_connection_base_url').val()) },
        } } : {}),
    };
}

function saveCustomConnectionFromEditor() {
    const settings = extension_settings[extensionName];
    const draft = readCustomConnectionDraft();
    const validation = validateCustomConnection(draft);
    if (!validation.valid) throw new TypeError(validation.errors[0]?.message || 'Invalid custom connection.');
    const oldCredential = getCustomConnectionKey(settings, getCustomConnection(settings, validation.connection.id));
    cancelModelDiscovery(validation.connection.id);
    settings.custom_connections = upsertCustomConnection(getCustomConnectionStore(settings), validation.connection);
    if (!settings.custom_connection_keys || typeof settings.custom_connection_keys !== 'object' || Array.isArray(settings.custom_connection_keys)) settings.custom_connection_keys = {};
    const enteredKey = String($('#cig_custom_connection_key').val() || '');
    if (validation.connection.credentialRef && enteredKey) {
        const keyChanged = settings.custom_connection_keys[validation.connection.credentialRef] !== enteredKey;
        settings.custom_connection_keys[validation.connection.credentialRef] = enteredKey;
        if (keyChanged) {
            const store = getCustomConnectionStore(settings);
            settings.custom_connections = migrateCustomConnections({ ...store,
                evidence: { ...store.evidence, [validation.connection.id]: undefined },
                modelEvidence: { ...store.modelEvidence, [validation.connection.id]: undefined },
                confirmations: { ...store.confirmations, [validation.connection.id]: undefined },
            });
        }
    }
    if (!validation.connection.credentialRef && draft.id) delete settings.custom_connection_keys[customCredentialRef(draft.id)];
    if (oldCredential !== getCustomConnectionKey(settings, validation.connection)) bumpCatalogAuthRevision(settings, validation.connection.id);
    settings.custom_connection_editor_id = validation.connection.id;
    setupEditorProviderId = validation.connection.id;
    customConnectionDraftId = validation.connection.id;
    renderProviderDropdown();
    $('#cig_provider').val(settings.provider);
    renderCustomConnectionEditor();
    refreshManagedModels();
    saveSettingsDebounced();
    void fetchManagedProviderModels({ automatic: true });
    return validation.connection;
}

async function testCustomConnectionFromEditor() {
    let connection;
    try {
        connection = selectedCustomConnection(extension_settings[extensionName]);
        if (!connection) throw new Error('Save the connection before loading its models.');
        const draft = validateCustomConnection(readCustomConnectionDraft());
        if (!draft.valid || connectionRevision(draft.connection) !== connectionRevision(connection) || String($('#cig_custom_connection_key').val() || '')) throw new Error('Save your changes before loading models.');
    }
    catch (error) { toastr.warning(error.message, 'Context Image Generation'); return; }
    const settings = extension_settings[extensionName];
    const capturedRevision = connectionRevision(connection);
    const capturedAuthRevision = ownValue(settings.catalog_auth_revisions, connection.id);
    const testToken = ++modelDiscoveryUiSequence;
    const control = $('#cig_custom_connection_test');
    setBusyState(control, true, { busyTitle: 'Testing connection…' });
    try {
        const store = getCustomConnectionStore(settings);
        const result = await discoverCustomConnectionModels({
            connection,
            authPreset: connection.catalogAuth || (connection.credentialRef ? (connection.protocol === 'gemini-compatible' ? 'gemini-api-key' : 'bearer') : 'none'),
            credential: getCustomConnectionKey(settings, connection),
            existingEvidence: store.evidence[connection.id],
            savedModels: store.models[connection.id] || [],
            fetchImpl: fetch,
        });
        const currentSettings = extension_settings[extensionName];
        if (capturedAuthRevision !== ownValue(currentSettings.catalog_auth_revisions, connection.id) || testToken !== modelDiscoveryUiSequence || !isCurrentCustomDiscoveryCompletion({
            providerId: connection.id,
            capturedRevision,
            result,
            currentConnection: getCustomConnection(currentSettings, connection.id),
        })) return;
        const mergedModels = mergeCustomDiscoveryModelRecords(
            getProviderModelEntries(currentSettings, connection.id), result, connection,
        );
        if (result.warning) { toastr.info(result.warning.userMessage, 'Context Image Generation'); return; }
        const existing = getProviderModelEntries(currentSettings, connection.id);
        const ids = new Set(mergedModels.map(model => model.id));
        const preserved = [...mergedModels, ...existing.filter(model => !ids.has(model.id))];
        assertCatalogAdmission(existing, preserved);
        setProviderModelRecords(currentSettings, connection.id, preserved);
        setProviderDiscoveryState(currentSettings, connection.id, result);
        if (!result.warning || result.warning.code === 'DISCOVERY_EMPTY') {
            toastr.success(getCustomCatalogRefreshMessage(result.models), 'Context Image Generation');
        } else toastr.warning(result.warning.userMessage, 'Context Image Generation');
        renderProviderDropdown();
        $('#cig_provider').val(currentSettings.provider);
        refreshManagedModels();
        renderCustomConnectionEditor();
        saveSettingsDebounced();
    } catch (error) {
        showGenerationError(error, 'Refresh custom models');
    } finally {
        setBusyState(control, false);
    }
}

async function deleteSelectedCustomConnection() {
    const settings = extension_settings[extensionName];
    const connection = selectedCustomConnection(settings);
    if (!connection || !getCustomConnectionStore(settings).connections[connection.id]) return;
    if (!await confirmDestructiveAction('Delete connection? Its saved models, route evidence, and saved key will be removed.', 'Delete connection')) return;
    cancelModelDiscovery(connection.id);
    const result = removeCustomConnectionFromSettings(settings, connection.id);
    if (!result.removed) return;
    Object.assign(settings, result.settings);
    customConnectionDraftId = '';
    clearSetupRuntimeIssue();
    renderProviderDropdown();
    $('#cig_provider').val(settings.provider);
    updateModelDropdown();
    toggleProviderSpecificSettings();
    renderModelManager();
    renderCustomConnectionEditor();
    saveSettingsDebounced();
    toastr.success('Custom connection deleted.', 'Context Image Generation');
}

function renderRetiredProviderNotice() {
    const settings = extension_settings[extensionName];
    const retired = settings.provider && !getProviderDefinition(settings.provider) && !getCustomConnection(settings, settings.provider);
    $('#cig_retired_provider').prop('hidden', !retired);
    if (retired) {
        $('#cig_retired_provider_text').text(`${settings.provider} is retired. Its saved data is preserved. Choose another connection to generate images.`);
        $('#cig_convert_retired').prop('hidden', !convertLegacyProviderToCustom(settings.provider, 'connection:00000000-0000-4000-8000-000000000000').valid);
    }
}

function renderProviderDropdown() {
    const settings = extension_settings[extensionName] || {};
    const $providerSelect = $('#cig_provider').empty();
    const customConnections = Object.values(getCustomConnectionStore(settings).connections);
    const inactiveSelection = customConnections.find(connection => connection.id === settings.provider && connection.enabled === false);
    if (settings.provider && !getProviderDefinition(settings.provider) && !getCustomConnection(settings, settings.provider)) $providerSelect.append($('<option>').val(settings.provider).text(`${settings.provider} (retired — choose a connection)`).prop('disabled', true));
    if (inactiveSelection) $providerSelect.append($('<option>').val(inactiveSelection.id).text(`${inactiveSelection.label} (disabled)`).prop('disabled', true));
    for (const provider of projectProviderOptions({ customConnections })) {
        if (provider.available === false && provider.id !== settings.provider) continue;
        const definition = getProviderDefinition(provider.id);
        $providerSelect.append($('<option>').val(provider.id).text(provider.label || provider.id).prop('disabled', provider.available === false));
    }
    $providerSelect.val(settings.provider || 'makersuite');
}

function useImageConnection(providerId) {
    const settings = extension_settings[extensionName];
    const custom = getCustomConnection(settings, providerId);
    const provider = getProviderDefinition(providerId);
    if ((!custom && !provider) || custom?.enabled === false || provider?.available === false) return;
    cancelModelDiscovery(settings.provider);
    activateImageConnection(settings, providerId);
    $('#cig_model_search').val('');
    clearSetupRuntimeIssue();
    renderProviderDropdown();
    refreshManagedModels();
    $('#cig_aspect_ratio').val(settings.aspect_ratio); $('#cig_image_size').val(settings.image_size);
    $('#cig_thinking_level').val(settings.thinking_level); $('#cig_use_google_search').prop('checked', settings.use_google_search);
    $('#cig_connection_editor').prop('hidden', true);
    renderRetiredProviderNotice();
    saveSettingsDebounced();
    void fetchManagedProviderModels({ automatic: true });
}

function openConnectionEditor(providerId = '') {
    const settings = extension_settings[extensionName];
    setupEditorProviderId = providerId;
    const custom = getCustomConnection(settings, providerId);
    if (custom) { settings.custom_connection_editor_id = custom.id; customConnectionDraftId = custom.id; }
    else if (providerId === 'custom') { settings.custom_connection_editor_id = ''; customConnectionDraftId = createCustomConnectionId(); }
    renderCustomConnectionEditor();
    $('#cig_connection_editor').prop('hidden', false);
    $('#cig_connection_preset').trigger('focus');
}

function renderConnectionEditorMode() {
    const settings = extension_settings[extensionName] || {};
    const preset = $('#cig_connection_preset').empty();
    preset.append($('<option>').val('').text('Choose a provider'));
    for (const provider of getProviderDefinitions().filter(provider => provider.available !== false)) {
        preset.append($('<option>').val(provider.id).text(provider.label || provider.id));
    }
    preset.append($('<option>').val('custom').text('Custom API'));
    const custom = setupEditorProviderId === 'custom' || Boolean(getCustomConnection(settings, setupEditorProviderId));
    preset.val(custom ? 'custom' : setupEditorProviderId);
    $('#cig_custom_connection_editor').toggle(custom);
    const builtin = getProviderDefinition(setupEditorProviderId);
    $('#cig_builtin_connection_fields').toggle(Boolean(builtin));
    const activeLabel = getCustomConnection(settings, settings.provider)?.label || getProviderDefinition(settings.provider)?.label || settings.provider;
    const editingLabel = getCustomConnection(settings, setupEditorProviderId)?.label || builtin?.label || 'New connection';
    $('#cig_connection_editing_status').text(`${editingLabel}. Images currently use ${activeLabel || 'no connection'}.`);
    if (builtin) {
        const ui = projectProviderUi(builtin.id, settings.model);
        $('#cig_provider_key_container').toggle(ui.requiresApiKey);
        $('#cig_provider_api_key_label').text(ui.credential.label);
        $('#cig_provider_api_key').val('').attr('placeholder', getProviderApiKey(settings, builtin.id) ? 'Key saved — enter a new key to replace it' : 'Enter API key');
        $('#cig_provider_info').text(ui.credential.setupHelp || '').toggle(Boolean(ui.credential.setupHelp));
        $('#cig_builtin_connection_clear_key').prop('checked', false);
        $('#cig_builtin_connection_save').toggle(ui.requiresApiKey);
        $('#cig_builtin_connection_use').prop('disabled', ui.requiresApiKey && !getProviderApiKey(settings, builtin.id));
    }
    return custom;
}

function getSetupModelContext(settings) {
    const providerId = settings.provider || 'makersuite';
    const localEntries = getProviderModelEntries(settings, providerId);
    const discoveryState = getProviderDiscoveryState(settings, providerId);
    const ui = projectSelectedProviderUi(settings, providerId, settings.model, { localEntries, discoveryEvidence: discoveryState.evidence, discoveryWarning: discoveryState.warning });
    if (!ui) return undefined;
    const raw = getCustomConnection(settings, providerId) ? localEntries : mergeProviderModels(providerId, localEntries);
    const all = raw.map(model => ({
        id: model.id,
        label: `${model.label || model.id}${model.label && model.label !== model.id ? ` — ${model.id}` : ''}${model.source?.kind !== 'built-in' && model.capabilities?.imageGeneration?.state !== 'supported' && model.routeEvidence?.state !== 'verified' ? ' — unverified' : ''}`,
        knownImage: model.source?.kind === 'built-in' || (!model.source && Boolean(model.transport)) || model.capabilities?.imageGeneration?.state === 'supported' || model.routeEvidence?.state === 'verified',
    }));
    if (settings.model && !all.some(model => model.id === settings.model)) all.push({ id: settings.model, label: `${settings.model} — not in the latest list` });
    const models = projectSetupModels(all, { selectedModelId: settings.model, query: $('#cig_model_search').val(), showAll: settings.show_all_models !== false });
    return { providerId, models, selectedModelId: settings.model || '', ui };
}

function configureHostCatalogModel(settings, modelId) {
    if (!['makersuite', 'openrouter'].includes(settings.provider) || getModelDefinition(settings.provider, modelId)) return;
    const records = getProviderModelEntries(settings, settings.provider);
    const record = records.find(item => item.id === modelId);
    if (!record || record.transportId || record.transport) return;
    const replacement = { ...record, source: { kind: 'manual' }, transportId: 'host-chat-image', routeEvidence: {
        state: 'configured', source: 'user-configured-protocol', protocol: 'host-chat-image', requestShapeRevision: 'host-chat-image-v1', observedAt: new Date().toISOString(),
    } };
    setProviderModelRecords(settings, settings.provider, records.map(item => item === record ? replacement : item));
}

const modelSelectorController = createModelSelectorController($, {
    onModelSelected: configureHostCatalogModel,
    getSettings: () => extension_settings[extensionName],
    getModelContext: getSetupModelContext,
    getSelectedRoute: getSelectedModelRoute,
    cancelDiscovery: cancelModelDiscovery,
    clearRuntimeIssue: clearSetupRuntimeIssue,
    renderCapabilityUi: () => {
        const settings = extension_settings[extensionName];
        $('#cig_aspect_ratio').val(settings.aspect_ratio); $('#cig_thinking_level').val(settings.thinking_level);
        $('#cig_use_google_search').prop('checked', settings.use_google_search);
        toggleImageSizeVisibility();
    },
    renderReadinessUi: renderSetupReadiness,
    renderModelManagerUi: renderModelManager,
    renderAppearanceUi: () => {},
    persistSettings: saveSettingsDebounced,
});

function updateModelDropdown() {
    const context = modelSelectorController.updateModelDropdown();
    const ui = context?.ui;
    if (!ui) return;
    const discovery = ui.modelDiscovery;
    const statusParts = [];
    if (ui.available === false) statusParts.push(ui.unavailableReason || 'This provider is unavailable until a server adapter is available.');
    if (discovery.warning?.userMessage) statusParts.push(discovery.warning.userMessage);
    else if (discovery.evidence) {
        statusParts.push(`Source: ${discovery.evidence.source}`);
        if (discovery.lastRefresh) statusParts.push(`Last refreshed: ${new Date(discovery.lastRefresh).toLocaleString()}`);
    } else if (!discovery.refreshEnabled && discovery.disabledReason) statusParts.push(discovery.disabledReason);
    $('#cig_model_discovery_status').text(statusParts.join(' · '));
    $('#cig_model_last_updated').text(discovery.lastRefresh ? `Updated ${new Date(discovery.lastRefresh).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}` : '');
    $('#cig_model_refresh')
        .toggle(discovery.refreshEnabled)
        .prop('disabled', !discovery.refreshEnabled)
        .attr('title', discovery.refreshEnabled ? 'Refresh available models' : discovery.disabledReason || 'Model refresh is unavailable');
    $('#cig_model_refresh_hint')
        .text(discovery.refreshEnabled ? '' : discovery.disabledReason || '')
        .toggle(!discovery.refreshEnabled && Boolean(discovery.disabledReason));
}

function activateSettingsTab(tabId, { persist = true } = {}) {
    const selectedTab = normalizeSettingsTab(tabId);
    const tabs = $('#cig_settings [data-cig-tab]');
    const panels = $('#cig_settings [data-cig-panel]');
    if (!tabs.length || !panels.length) return selectedTab;

    tabs.each(function () {
        const isActive = $(this).attr('data-cig-tab') === selectedTab;
        $(this)
            .attr('aria-selected', isActive.toString())
            .attr('tabindex', isActive ? '0' : '-1');
    });
    panels.each(function () {
        const isActive = $(this).attr('data-cig-panel') === selectedTab;
        $(this).prop('hidden', !isActive);
    });

    if (persist) {
        const settings = extension_settings[extensionName];
        settings.ui_last_settings_tab = selectedTab;
        saveSettingsDebounced();
    }
    return selectedTab;
}

function selectInitialSettingsTab(settings) {
    const providerId = settings.provider || 'makersuite';
    const providerUi = projectSelectedProviderUi(settings, providerId, settings.model, {
        localEntries: getProviderModelEntries(settings, providerId),
    });
    const readiness = deriveSetupReadiness({
        providerUi,
        providerId,
        modelId: settings.model,
        apiKey: getProviderApiKey(settings, providerId),
        route: getSelectedModelRoute(settings),
    });
    activateSettingsTab(resolveInitialSettingsTab({ savedTab: settings.ui_last_settings_tab, readiness }), { persist: false });
}

async function loadSettings() {
    const persistedSettings = extension_settings[extensionName];
    const hadGlobalAvatarPreference = Object.hasOwn(persistedSettings || {}, 'use_avatars');
    const hadExplicitPreviousImageOptIn = Number(persistedSettings?.previous_image_opt_in_version) >= 1;
    const loadedSettings = loadExtensionSettings(defaultSettings, persistedSettings);
    extension_settings[extensionName] = loadedSettings.settings;
    let settingsMigrated = loadedSettings.changed;

    // Restore the single avatar-reference preference. Existing split settings
    // migrate once: either previously enabled avatar keeps references enabled.
    const existingProviderSettings = extension_settings[extensionName];
    const migratedProviderSettings = migrateProviderSettings(existingProviderSettings);
    const providerSettingsChange = replaceWhenChanged(existingProviderSettings, () => migratedProviderSettings, providerSettingsEquivalent);
    if (providerSettingsChange.changed) {
        extension_settings[extensionName] = providerSettingsChange.value;
        settingsMigrated = true;
    }
    const cigSettings = extension_settings[extensionName];
    if (!hadGlobalAvatarPreference && (persistedSettings?.use_char_avatar !== undefined || persistedSettings?.use_user_avatar !== undefined)) {
        cigSettings.use_avatars = Boolean(persistedSettings.use_char_avatar || persistedSettings.use_user_avatar);
        settingsMigrated = true;
    }
    if (removeRetiredGenerationDeadline(cigSettings)) settingsMigrated = true;
    if (!hadExplicitPreviousImageOptIn) {
        // Privacy-first migration: old versions could leave this enabled as
        // test/profile state. Require one deliberate opt-in on the new UI.
        cigSettings.use_previous_image = false;
        cigSettings.previous_image_opt_in_version = 1;
        settingsMigrated = true;
    }
    if (!cigSettings.provider_keys || typeof cigSettings.provider_keys !== 'object' || Array.isArray(cigSettings.provider_keys)) {
        cigSettings.provider_keys = {};
        settingsMigrated = true;
    }
    if (!cigSettings.provider_models || typeof cigSettings.provider_models !== 'object' || Array.isArray(cigSettings.provider_models)) {
        cigSettings.provider_models = {};
        settingsMigrated = true;
    }
    if (!cigSettings.model_discovery || typeof cigSettings.model_discovery !== 'object' || Array.isArray(cigSettings.model_discovery)) {
        cigSettings.model_discovery = {};
        settingsMigrated = true;
    }
    if (!Object.hasOwn(cigSettings.provider_keys, 'linkapi') && cigSettings.linkapi_key) {
        cigSettings.provider_keys.linkapi = cigSettings.linkapi_key;
        settingsMigrated = true;
    }

    if (settingsMigrated) {
        void persistExtensionSettings(cigSettings, saveSettingsDebounced);
    }

    void resumePendingSceneState();


    renderProviderDropdown();
    $('#cig_provider').val(extension_settings[extensionName].provider);
    updateModelDropdown();
    $('#cig_model').val(extension_settings[extensionName].model);
    $('#cig_provider_api_key').val('');
    $('#cig_aspect_ratio').val(extension_settings[extensionName].aspect_ratio);
    $('#cig_image_size').val(extension_settings[extensionName].image_size);
    $('#cig_thinking_level').val(extension_settings[extensionName].thinking_level);
    $('#cig_use_google_search').prop('checked', extension_settings[extensionName].use_google_search);
    $('#cig_show_all_models').prop('checked', cigSettings.show_all_models !== false);
    $('#cig_use_avatars').prop('checked', extension_settings[extensionName].use_avatars);
    $('#cig_debug_logging').prop('checked', extension_settings[extensionName].debug_logging === true);
    $('#cig_include_descriptions').prop('checked', extension_settings[extensionName].include_descriptions);
    $('#cig_use_previous_image').prop('checked', extension_settings[extensionName].use_previous_image);
    $('#cig_system_instruction').val(extension_settings[extensionName].system_instruction);
    toggleImageSizeVisibility();
    toggleProviderSpecificSettings();
    renderModelManager();
    renderSetupReadiness(cigSettings);
    renderSetupRuntimeIssue();
    galleryRenderState.markDirty();
    galleryRenderState.refresh();
    renderCustomConnectionEditor();
    selectInitialSettingsTab(cigSettings);
    renderRetiredProviderNotice();
    void fetchManagedProviderModels({ automatic: true });
}

function toggleProviderSpecificSettings() {
    const settings = extension_settings[extensionName];
    const ui = projectSelectedProviderUi(settings, settings.provider, settings.model, { localEntries: getProviderModelEntries(settings, settings.provider) });
    if (!ui) return;
    $('#cig_provider_advanced_container').toggle(Boolean(ui.credential?.advancedHelp));
    $('#cig_provider_advanced_info').text(ui.credential?.advancedHelp || '');
    renderSetupReadiness(settings);
}

function renderModelManager() {
    const settings = extension_settings[extensionName];
    const providerId = settings.provider || 'makersuite';
    const custom = getCustomConnection(settings, providerId);
    const route = getSelectedModelRoute(settings);
    const builtin = getModelDefinition(providerId, settings.model);
    const select = $('#cig_model_method').empty();
    select.append($('<option>').val('').text('Choose a generation method'));
    const methods = custom ? Object.keys(custom.generationMethods || { [custom.protocol]: {} })
        : getProviderDefinition(providerId)?.transportIds || Object.keys(getProviderDefinition(providerId)?.transports || {});
    for (const method of methods) {
        const id = resolveAdapterId(method) || method;
        if (!['openai-images', 'sillytavern-gemini-proxy', 'gemini-compatible'].includes(id)) continue;
        select.append($('<option>').val(method).text(id === 'openai-images' ? 'Images API (GPT image)' : 'Gemini-compatible'));
    }
    const selectedMethod = custom ? (route?.protocol || '') : (route.model?.transportId || route.model?.transport || '');
    select.val(selectedMethod).prop('disabled', Boolean(builtin));
    $('#cig_model_method_container').toggle(Boolean(settings.model) && !builtin);
    $('#cig_model_method_note').text(!settings.model ? '' : builtin ? 'Generation method supplied by the provider preset.' : !route.transportId ? 'Choose the method documented by your provider. Model names do not determine the method.' : 'This method is saved for this model. Optional image features stay off until supported.');
    const state = getProviderDiscoveryState(settings, providerId);
    $('#cig_model_discovery_note').text(state.warning ? 'Models could not be refreshed. Your active connection and selected model are unchanged.' : 'Refresh updates this connection’s catalog without changing your selection.');
    void renderHostCompatibilityNotice(settings, route);
    renderSetupReadiness(settings);
}

async function renderHostCompatibilityNotice(settings, route = getSelectedModelRoute(settings)) {
    const modelId = String(settings?.model || '').trim();
    const transportId = route?.transportId || route?.model?.transportId || route?.transport || '';
    const requestKey = `${settings?.provider || ''}:${modelId}:${transportId}`;
    const note = $('#cig_host_compatibility_note').text('').prop('hidden', true);
    const showCompatibility = (compatibility) => {
        const current = extension_settings[extensionName] || {};
        const currentRoute = getSelectedModelRoute(current);
        const currentTransport = currentRoute?.transportId || currentRoute?.model?.transportId || currentRoute?.transport || '';
        if (`${current.provider || ''}:${String(current.model || '').trim()}:${currentTransport}` !== requestKey) return;
        note.text(compatibility.userMessage || '').prop('hidden', compatibility.state !== 'advisory');
    };
    if (hostCompatibilityCache.has(requestKey)) {
        showCompatibility(hostCompatibilityCache.get(requestKey));
        return;
    }
    if (hostCompatibilityRequest?.key === requestKey) return;
    hostCompatibilityRequest?.controller.abort();
    const controller = new AbortController();
    hostCompatibilityRequest = { key: requestKey, controller };
    try {
        const compatibility = await readHostImageModelCompatibility({ modelId, transportId, signal: controller.signal });
        if (controller.signal.aborted || hostCompatibilityRequest?.controller !== controller) return;
        hostCompatibilityCache.set(requestKey, compatibility);
        showCompatibility(compatibility);
    } catch (error) {
        if (error?.name !== 'AbortError') note.text('').prop('hidden', true);
    } finally {
        if (hostCompatibilityRequest?.controller === controller) hostCompatibilityRequest = null;
    }
}

function refreshManagedModels() {
    updateModelDropdown();
    toggleImageSizeVisibility();
    toggleProviderSpecificSettings();
    renderModelManager();
    renderSetupReadiness(extension_settings[extensionName]);
}

function saveManagedModel() {
    const settings = extension_settings[extensionName];
    const providerId = settings.provider || 'makersuite';
    const id = String($('#cig_managed_model_id').val() || '').trim();
    if (!id || id.length > 240 || /[\u0000-\u001f]/u.test(id)) { toastr.warning('Enter a model ID, up to 240 characters.'); return; }
    const current = getProviderModelEntries(settings, providerId);
    const custom = getCustomConnection(settings, providerId);
    if (!current.some(model => model.id === id) && !getModelDefinition(providerId, id)) {
        const entry = { id, providerId, source: { kind: 'manual' }, ...(custom ? { transportId: custom.protocol === 'gemini-compatible' ? 'sillytavern-gemini-proxy' : 'openai-images' } : {}) };
        setProviderModelRecords(settings, providerId, [...current, entry]);
    }
    rememberImageModel(settings, id);
    configureHostCatalogModel(settings, id);
    clearSetupRuntimeIssue();
    refreshManagedModels();
    saveSettingsDebounced();
}

function saveSelectedModelMethod(method) {
    const settings = extension_settings[extensionName];
    const providerId = settings.provider;
    if (!settings.model || !method || getModelDefinition(providerId, settings.model)) return;
    const custom = getCustomConnection(settings, providerId);
    const methods = custom ? Object.keys(custom.generationMethods || { [custom.protocol]: {} }) : getProviderDefinition(providerId)?.transportIds || Object.keys(getProviderDefinition(providerId)?.transports || {});
    if (!methods.includes(method)) return;
    const transportId = custom ? (method === 'gemini-compatible' ? 'sillytavern-gemini-proxy' : 'openai-images') : method;
    const protocol = transportId === 'host-chat-image' ? 'host-chat-image' : (resolveAdapterId(transportId) || transportId) === 'openai-images' ? 'openai-images' : 'gemini-compatible';
    const entries = getProviderModelEntries(settings, providerId);
    const previous = entries.find(model => model.id === settings.model) || { id: settings.model, providerId };
    const replacement = { ...previous, source: { kind: 'manual' }, transportId, capabilities: {}, routeEvidence: { state: 'configured', source: 'user-configured-protocol', observedAt: new Date().toISOString(), protocol, requestShapeRevision: protocol === 'host-chat-image' ? 'host-chat-image-v1' : protocol === 'openai-images' ? 'openai-images-v1' : 'st-gemini-proxy-v1' } };
    setProviderModelRecords(settings, providerId, [...entries.filter(model => model.id !== settings.model), replacement]);
    clearSetupRuntimeIssue();
    refreshManagedModels();
    saveSettingsDebounced();
}

function toggleImageSizeVisibility() {
    const settings = extension_settings[extensionName];
    const providerId = settings.provider || 'makersuite';
    const connection = getCustomConnection(settings, providerId);
    const discoveryState = getProviderDiscoveryState(settings, providerId);
    const ui = projectProviderControls(providerId, settings.model, settings.image_size, {
        localEntries: getProviderModelEntries(settings, providerId),
        connection,
        discoveryEvidence: discoveryState.evidence,
        discoveryWarning: discoveryState.warning,
        credentialConfigured: Boolean(getCustomConnectionKey(settings, connection)),
    });
    if (!ui) return;
    const imageSizePreference = projectImageSizePreference(settings.image_size, ui.imageSizeOptions);
    $('#cig_image_size_container').toggle(imageSizePreference.showControl);
    $('#cig_image_size_capability_note').text(imageSizePreference.note).prop('hidden', !imageSizePreference.note);
    $('#cig_flash2_options').prop('hidden', !(ui.supportsThinking || ui.supportsGoogleSearch));
    $('#cig_model_note').text(ui.modelNote || '').toggle(Boolean(ui.modelNote));
    renderReferenceCapabilityControls(ui.referenceCapabilityState);
    if (imageSizePreference.showControl) updateSizeDropdown(ui.imageSizeOptions, imageSizePreference.selectedValue);
}

function selectSetupModel(modelId) {
    modelSelectorController.selectSetupModel(modelId);
}

function renderReferenceCapabilityControls(referenceCapabilityState) {
    const settings = extension_settings[extensionName] || {};
    const referencePreferences = projectReferencePreferences({
        useAvatars: settings.use_avatars,
        usePreviousImage: settings.use_previous_image,
    }, referenceCapabilityState);
    $('#cig_avatar_reference_option').prop('hidden', false);
    $('#cig_previous_image_reference_option').prop('hidden', false);
    $('#cig_use_avatars').prop('disabled', !referencePreferences.enabled);
    $('#cig_use_previous_image').prop('disabled', !referencePreferences.enabled);
    $('#cig_reference_capability_note').text(referencePreferences.note).prop('hidden', !referencePreferences.note);
}

function updateSizeDropdown(imageSizeOptions, selectedValue = extension_settings[extensionName].image_size || '') {
    const $sizeSelect = $('#cig_image_size');
    $sizeSelect.empty().append('<option value="">Default</option>');
    for (const option of imageSizeOptions) $sizeSelect.append($('<option>').val(option.value).text(option.label));
    $sizeSelect.val(selectedValue);
}

async function materializeCapturedAvatarSource(source, signal) {
    if (!source?.url) return null;
    try {
        const artifact = await readHostImage(source.url, { kind: 'avatar', signal });
        return { mimeType: artifact.mimeType, data: artifact.imageData, role: source.role, name: source.name };
    } catch (error) {
        if (error?.name === 'AbortError') throw error;
        debugLog.warn('avatar-unavailable');
        return null;
    }
}

function getRecentMessages(depth, fromMessageId = null) {
    const context = getContext();
    const chat = context.chat;
    if (!chat || chat.length === 0) return [];

    const messages = [];
    const startIndex = fromMessageId !== null ? fromMessageId : chat.length - 1;

    for (let i = startIndex; i >= 0 && messages.length < depth; i--) {
        const message = chat[i];
        if (message.mes && !message.is_system) {
            const charName = (!message.is_user && message.name) || context.name2 || 'Character';
            const userName = name1 || 'User';
            messages.push({
                text: message.mes,
                isUser: message.is_user,
                name: message.is_user ? userName : charName,
            });
        }
    }

    return messages.reverse();
}

function getCharacterDescriptions() {
    const context = getContext();
    const character = context.characters[context.characterId];
    const userName = name1 || context.name1 || 'User';

    return {
        user_name: userName,
        user_persona: power_user.persona_description || '',
        char_name: context.name2 || 'Character',
        char_description: character?.description || '',
        char_scenario: character?.scenario || '',
    };
}

function cloneSnapshot(value) {
    if (value === undefined) return undefined;
    try { return JSON.parse(JSON.stringify(value)); } catch { return value; }
}

function createGenerationSettingsSnapshot(settings) {
    return projectGenerationSettings(settings);
}

function captureHostReferenceState(hostContext) {
    const entries = [...(hostContext.activeCharacter ? [hostContext.activeCharacter] : []), ...hostContext.groupMembers];
    const identities = entries.filter((entry, index) => entry?.avatar && entries.findIndex(other => other?.avatar === entry.avatar) === index)
        .map(entry => ({ id: `character:${entry.avatar}`, label: entry.name || 'Character', kind: 'character' }));
    if (hostContext.personaAvatar) identities.push({ id: `user:${hostContext.personaAvatar}`, label: hostContext.persona.name || 'User', kind: 'user' });
    return { ...hostContext, identities };
}



async function confirmCustomConnectionRoute(settings, invocation) {
    const connection = getCustomConnection(settings, settings.provider);
    if (!connection) return { accepted: true, confirmedRevision: '' };
    const model = getProviderModelEntries(settings, connection.id).find(entry => entry.id === settings.model);
    const route = resolveCustomModelRoute(connection, model);
    if (!route) throw new Error('Choose a generation method for this model in Setup.');
    if (model?.capabilities?.imageGeneration?.state === 'supported') return { accepted: true, confirmedRevision: route.revision };
    if (!['wand', 'slash', 'correction'].includes(invocation)) throw new Error(`Unsupported generation source: ${invocation || 'missing'}`);
    const content = $('<div>').text(`Try ${model.id} through ${connection.label}? This first image request uses ${route.protocol === 'gemini-compatible' ? 'Gemini-compatible generation' : 'the Images API'} at ${route.endpoint}. Your provider may charge for the image.`);
    const popup = new Popup(content, POPUP_TYPE.CONFIRM, null, { okButton: 'Generate image', cancelButton: 'Cancel', animation: 'fast' });
    if ((await popup.show()) !== POPUP_RESULT.AFFIRMATIVE) throw new Error('Custom connection generation was cancelled before any request.');
    return { accepted: true, confirmedRevision: route.revision };
}

function captureGenerationSnapshot(prompt, sender = null, messageId = null, focusText = null, target = null, invocation, routeConfirmation = {}, continuation = null) {
    const settings = extension_settings[extensionName];
    const providerId = settings.provider || 'makersuite';
    const modelId = settings.model;
    const customConnection = getCustomConnection(settings, providerId);
    const selectedCustomModel = customConnection ? getProviderModelEntries(settings, providerId).find(entry => entry.id === modelId) : null;
    const customRoute = customConnection ? resolveCustomModelRoute(customConnection, selectedCustomModel) : null;
    const customTransport = customRoute?.protocol === 'gemini-compatible' ? 'sillyTavernGeminiProxy' : 'openAiImages';
    let providerRoute = customConnection ? {
        provider: { id: customConnection.id, label: customConnection.label, credentialKey: customConnection.credentialRef || undefined,
            transports: customRoute ? { [customTransport]: { baseUrl: customRoute.endpoint } } : {} },
        model: selectedCustomModel,
        transport: customRoute ? customTransport : undefined,
    } : resolveProviderRoute(providerId, modelId);
    const localModel = getProviderModelEntries(settings, providerId).find((entry) => entry.id === modelId);
    if (!providerRoute.model && (localModel?.transportId || localModel?.transport)) {
        providerRoute = { ...providerRoute, model: { id: modelId, ...cloneSnapshot(localModel) }, transport: localModel.transportId || localModel.transport };
    }
    const legacyTransport = providerRoute.transport;
    if (!providerRoute.provider || !providerRoute.model || !legacyTransport) {
        throw new Error(`Provider/model route is unresolved: ${providerId}/${modelId}.`);
    }
    if (providerRoute.provider.available === false || providerRoute.provider.posture === 'future-server') {
        throw new Error(`${providerRoute.provider.label || providerId} is unavailable until a server adapter is available.`);
    }
    const transportId = resolveAdapterId(legacyTransport);
    if (!transportId) throw new Error(`Transport route is unresolved for ${providerId}/${modelId}.`);
    const routeModel = withRouteReferenceCapability(providerRoute.model || { id: modelId, providerId, transportId }, { transportId: legacyTransport, protocol: customRoute?.protocol });
    const preflightAccepted = true; // The explicit wand/slash request is the generation intent.
    const scenePrompt = continuation?.updatedScene !== undefined
        ? { sourceMessage: continuation.updatedScene, messageContent: continuation.updatedScene, focusText: null, nearbyMessages: [] }
        : buildScenePrompt({
            sourceMessage: prompt, focusText, sender: sender || '',
            nearbyMessages: invocation === 'correction' ? [] : cloneSnapshot(getRecentMessages(1, messageId)) || [],
            useStoryContext: invocation !== 'correction' && (messageId !== null || sender !== null),
        });
    const recentMessages = scenePrompt.nearbyMessages;
    let messageContent = scenePrompt.messageContent;
    let descriptionText = '';
    if (settings.include_descriptions && (invocation !== 'correction' || continuation?.allowDescriptions === true)) {
        const descriptions = getCharacterDescriptions();
        if (descriptions.user_persona) {
            descriptionText += `[${descriptions.user_name} (User) Description]: ${descriptions.user_persona}\n\n`;
        }
        if (descriptions.char_description) {
            descriptionText += `[${descriptions.char_name} (Character) Description]: ${descriptions.char_description}\n\n`;
        }
        if (descriptions.char_scenario) {
            descriptionText += `[Current Scenario]: ${descriptions.char_scenario}\n\n`;
        }
        descriptionText = descriptionText.trim();
    }
    // Capture host identities only. Historical feature settings remain opaque.
    const capability = resolveRouteReferenceCapability({ model: routeModel, transportId: legacyTransport, protocol: customRoute?.protocol });
    const activeCredential = getProviderApiKey(settings, providerId);
    const settingsSnapshot = createGenerationSettingsSnapshot(settings);
    const currentChatId = String(getContext().chatId || '');
    const previousImageEnabled = settingsSnapshot.use_previous_image === true;
    const galleryChatKey = galleryOwnershipChatKey();
    const previousImageGallery = previousImageEnabled && Array.isArray(settingsSnapshot.gallery)
        ? settingsSnapshot.gallery.filter(item => galleryChatKey && currentChatId && String(item?.chatId || '') === currentChatId && item?.chatKey === galleryChatKey) : [];
    const hostAppearanceContext = captureHostAppearanceContext();
    const hostReferenceState = captureHostReferenceState(hostAppearanceContext);
    const speakerId = getStableSpeakerIdentityId(sender, hostReferenceState.identities, hostAppearanceContext);
    const activeId = hostAppearanceContext.activeCharacterAvatar ? `character:${hostAppearanceContext.activeCharacterAvatar}` : '';
    const personaId = hostAppearanceContext.personaAvatar ? `user:${hostAppearanceContext.personaAvatar}` : '';
    const order = [speakerId, activeId, personaId, ...hostReferenceState.identities.map(identity => identity.id)].filter(Boolean);
    hostReferenceState.identities = [...new Set(order)].map(id => hostReferenceState.identities.find(identity => identity.id === id)).filter(Boolean);
    const appearanceIdentities = hostReferenceState.identities;
    const scenePlan = { schema: 1, sourcePassage: scenePrompt.sourceMessage, prompt: messageContent };
    const connectionId = routeModel.connectionId || `${providerId}:default`;
    const endpointClass = customRoute?.endpointClass || routeModel.endpointClass || legacyTransport;
    const planInput = {
        id: `generation:${getGenerationKey(prompt, messageId, target)}`,
        idempotencyKey: getGenerationKey(prompt, messageId, target),
        invocation,
        target: cloneSnapshot(target),
        provider: { providerId, modelId, transport: transportId, capabilities: routeModel.capabilities || routeModel },
        resolved: { connectionId, providerId, modelId, transportId, endpointClass, modelDefinition: routeModel, ...(routeModel.routeEvidence ? { routeEvidence: routeModel.routeEvidence } : {}), ...(providerRoute.provider?.transports?.[legacyTransport]?.baseUrl ? { endpoint: providerRoute.provider.transports[legacyTransport].baseUrl } : {}), capabilities: routeModel.capabilities || routeModel },
        prompt: { ...scenePrompt, sender: sender || '', messageContent, descriptionText, intent: 'scene' },
        scene: scenePlan,
        canonSnapshot: { references: [], assets: {}, omissions: [] },
        identities: appearanceIdentities,
        references: [],
        referenceContext: { speakerIdentityId: getStableSpeakerIdentityId(sender, appearanceIdentities, hostAppearanceContext) },
        options: {
            aspectRatio: settingsSnapshot.aspect_ratio, imageSize: settingsSnapshot.image_size, systemInstruction: settingsSnapshot.system_instruction,
            thinkingLevel: routeModel.supportsThinking ? settingsSnapshot.thinking_level : undefined, useGoogleSearch: routeModel.supportsGoogleSearch ? settingsSnapshot.use_google_search : false,
        },
        policy: { source: 'manual', preflightAccepted, routeConfirmationAccepted: routeConfirmation.accepted === true },
    };
    privateGenerationCredentials.set(settingsSnapshot, Object.freeze({ apiKey: activeCredential, reverseProxy: oai_settings.reverse_proxy || '' }));
    return Object.freeze({
        planInput, providerRoute: cloneSnapshot(providerRoute), routeModel: cloneSnapshot(routeModel), settingsSnapshot,
        previousImageGallery,
        referencesEnabled: Boolean(capability), avatarEnabled: settingsSnapshot.use_avatars === true,
        previousImageEnabled,
        appearanceIdentities,
        hostReferenceState,
        customConnection: customConnection ? cloneSnapshot(customConnection) : null,
        confirmedRevision: routeConfirmation.confirmedRevision || '',
    });
}

async function buildMessages(prompt, sender = null, messageId = null, focusText = null, invocation, plan = null, referenceAssets = {}) {
    if (!plan) throw new TypeError('buildMessages requires a captured GenerationPlan.');
    return buildGenerationMessages(plan, referenceAssets, buildReferenceMessageParts(plan, referenceAssets));
}

function getStableSpeakerIdentityId(sender, capturedIdentities = null, hostContext = null) {
    const context = hostContext || captureHostAppearanceContext();
    if (String(sender || '').startsWith('{{user}}')) return context.personaAvatar ? `user:${context.personaAvatar}` : 'user:display';
    const senderName = String(sender || '').match(/\(([^()]*)\)\s*$/u)?.[1]?.trim();
    if (senderName) {
        const identities = capturedIdentities || captureHostReferenceState(context).identities;
        const matches = identities.filter((identity) => identity.label.trim().toLocaleLowerCase('und') === senderName.toLocaleLowerCase('und'));
        if (matches.length === 1) return matches[0].id;
    }
    const character = context.activeCharacter || context.characters?.[context.characterId];
    return character?.avatar ? `character:${character.avatar}` : null;
}

function getGenerationKey(prompt, messageId, target = null) {
    return buildGenerationKey({
        chatId: target?.chatId ?? getContext().chatId,
        messageId,
        prompt,
    });
}

async function captureSceneGenerationRequest(request) {
    const origin = getContext();
    const capturedChatKey = activeRunChatKey(origin);
    const correction = request.source === 'correction' ? correctionOrigins.get(request.originToken) : null;
    if (request.source === 'correction' && (!correction || correction.chatKey !== activeRunChatKey() || correction.destination !== request.destination || correctionLocks.has(request.originToken) === false)) throw new Error('Reopen the source image before adjusting it.');
    const originChatId = request.target?.chatId ?? origin.chatId;
    const recoveryChat = {
        chatId: originChatId ?? null, groupId: origin.groupId || null, chatKey: galleryOwnershipChatKey(origin),
        requestBody: origin.groupId ? { id: originChatId } : { avatar_url: origin.characters?.[origin.characterId]?.avatar, file_name: originChatId },
    };
    const replayOriginal = request.source==='retry' ? replayStore.get(request.originRunId) : null;
    if (request.source==='retry') {
        const prior=runOrigins.get(request.originRunId);
        if (!replayOriginal || !prior || prior.chatKey!==activeRunChatKey() || (prior.target && !validateMessageTarget({target:prior.target,currentChatId:origin.chatId,currentChat:origin.chat}).safe)) throw replayReviewError();
    }
    const correctionRouteAtSubmit = correction ? JSON.stringify(getSelectedModelRoute(extension_settings[extensionName])) : null;
    const routeConfirmation = request.source==='retry' ? {accepted:true,confirmedRevision:getSelectedModelRoute(extension_settings[extensionName])?.revision || ''} : await confirmCustomConnectionRoute(extension_settings[extensionName], request.source);
    if (correction && correctionRouteAtSubmit !== JSON.stringify(getSelectedModelRoute(extension_settings[extensionName]))) throw new Error('The selected connection or model changed. Reopen Adjust before generating.');
    if (request.source === 'correction' && request.admissionSignal?.aborted) throw Object.assign(new Error('Correction cancelled before generation.'), {name:'AbortError',code:'ABORTED',category:'cancelled'});
    if (capturedChatKey !== activeRunChatKey() || String(getContext().chatId || '') !== String(originChatId || '')) throw new Error('The original chat is no longer active. No request was sent.');
    const updatedScene = correction && request.replaceScene ? buildUpdatedScenePrompt(request.prompt) : undefined;
    let snapshot;
    try { snapshot = captureGenerationSnapshot(
        request.prompt,
        request.sender,
        request.messageId ?? null,
        request.focusText ?? null,
        request.target ?? null,
        request.source,
        routeConfirmation,
        { allowDescriptions: correction?.contextualReferences === true, updatedScene },
    ); } catch(error) { if(request.source==='retry')throw replayReviewError();throw error; }
    let planInput = replayOriginal ? { ...snapshot.planInput, originRunId:request.originRunId,
        prompt:{...snapshot.planInput.prompt,sourceMessage:replayOriginal.scene,messageContent:replayOriginal.scene,focusText:null,nearbyMessages:[]},
        scene:{schema:1,sourcePassage:replayOriginal.scene,prompt:replayOriginal.scene}, } : snapshot.planInput;
    if (correction) {
        if (request.useSource && (!snapshot.referencesEnabled || !supportsCorrectionSource(extension_settings[extensionName]))) throw new Error('This route cannot use the source image. Reopen Adjust to review text-only correction.');
        if (!correction.scene && !request.useSource) throw new Error('This image needs an explicit source reference because its scene text is unavailable.');
        const scene = updatedScene ?? buildCorrectionPrompt({ scene: correction.scene, change: request.prompt });
        planInput = { ...planInput, originArtifactId: correction.artifactId,
            idempotencyKey: JSON.stringify(['correction', correction.chatKey, correction.artifactId, request.destination, request.target || null, request.prompt, request.useSource, request.replaceScene === true]),
            prompt: { ...planInput.prompt, sourceMessage: scene, messageContent: scene, descriptionText: correction.contextualReferences ? planInput.prompt.descriptionText : '', nearbyMessages: [], focusText: null },
            scene: { schema: 1, sourcePassage: scene, prompt: scene } };
    }
    privateReplayGuards.set(snapshot.settingsSnapshot,replayConfigurationState());
    const previousImageEnabled = snapshot.previousImageEnabled && (!correction || (request.replaceScene && correction.contextualReferences));
    const scopedRecoveryChat = correction && request.destination === 'preview-gallery'
        ? { ...recoveryChat, chatId: correction.chatId, chatKey: correction.contextualReferences ? recoveryChat.chatKey : null }
        : recoveryChat;
    return Object.freeze({ ...snapshot, planInput, request, correction,
        trustedChatKey: correction ? (correction.contextualReferences ? correction.chatKey : null) : capturedChatKey,
        avatarEnabled: snapshot.avatarEnabled && (!correction || correction.contextualReferences),
        previousImageEnabled, recoveryChat: scopedRecoveryChat, replayOriginal,
        routeState: JSON.stringify(getSelectedModelRoute(extension_settings[extensionName])),
    });
}

async function collectSceneGenerationReferences(snapshot, _request, context = {}) {
    const assets = {}, references = [], omissions = [];
    const cap = snapshot.referencesEnabled ? snapshot.planInput.provider.capabilities?.referenceImages?.maxCount : 0;
    const limit = Number.isInteger(cap) && cap >= 0 ? Math.min(cap, 16) : 0;
    const host = snapshot.hostReferenceState;
    const candidates = snapshot.avatarEnabled && snapshot.referencesEnabled ? host.identities.map(identity => ({
        id: identity.kind === 'user' ? 'host:user' : `host:character:${identity.id}`,
        identityId: identity.id, sourceId: identity.id, assetId: identity.kind === 'user' ? 'asset:host-user' : `asset:${identity.id}`,
        role: 'host-avatar', label: identity.label,
    })) : [];
    if (snapshot.correction && snapshot.request.useSource) candidates.unshift({ id: 'correction-source', assetId: 'asset:correction-source', role: 'correction-source', label: 'source image' });
    if (snapshot.previousImageEnabled && snapshot.previousImageGallery[0] && snapshot.referencesEnabled) candidates.push({
        id: 'previous-image', assetId: 'asset:previous-image', role: 'legacy-previous', label: 'previous image',
    });
    // Admit the final ordered set before fetching any bytes; no cast inference.
    for (const reference of candidates.slice(0, limit)) {
        let artifact = null;
        if (reference.role === 'correction-source') {
            const source = await readHostImage(snapshot.correction.source, { kind: 'gallery', signal: context.signal });
            artifact = { data: source.imageData, mimeType: source.mimeType };
        } else if (reference.role === 'host-avatar') artifact = await materializeCapturedAvatarSource(host.assetSources[reference.sourceId], context.signal);
        else {
            const url = await galleryItemToDataUrl(snapshot.previousImageGallery[0], context.signal);
            if (url) { const match = /^data:([^;]+);base64,(.*)$/s.exec(url); if (match) artifact = { mimeType: match[1], data: match[2] }; }
        }
        if (artifact) { references.push(reference); assets[reference.assetId] = artifact; }
        else omissions.push({ candidate: reference, id: reference.id, reason: 'asset-unavailable' });
    }
    for (const reference of candidates.slice(limit)) omissions.push({ candidate: reference, id: reference.id, reason: 'provider-cap' });
    if (omissions.some(item => item.reason === 'asset-unavailable')) toastr.info('Some reference images were unavailable. Generating with the remaining references.', 'Context Image Generation');
    // Live opt-out is monotone: a later opt-in never adds uncaptured references.
    const live = extension_settings[extensionName];
    for (let index = references.length - 1; index >= 0; index--) {
        const reference = references[index];
        if ((reference.role === 'host-avatar' && live.use_avatars !== true) || (reference.role !== 'host-avatar' && reference.role !== 'correction-source' && live.use_previous_image !== true)) {
            references.splice(index, 1); delete assets[reference.assetId];
            omissions.push({ candidate: reference, id: reference.id, reason: 'disabled-before-dispatch' });
        }
    }
    const planInput = { ...snapshot.planInput, references, referencePlan: { selected: references, omitted: omissions }, referenceOmissions: omissions, canonSnapshot: { references: [], assets, omissions: [] } };
    const plan = createGenerationPlan(planInput);
    const messages = buildGenerationMessages(plan, assets, buildReferenceMessageParts(plan, assets));
    const dispatchedPlan = createGenerationPlan({ ...planInput, messages });
    lastGenerationPlanInspection = sanitizeDetailsTree(inspectGenerationPlan(dispatchedPlan), [...detailsSecrets(),...Object.values(privateGenerationCredentials.get(snapshot.settingsSnapshot) || {})]);
    const connection = snapshot.customConnection ? { ...snapshot.customConnection, providerId: dispatchedPlan.resolved.providerId, confirmedRevision: snapshot.confirmedRevision }
        : { id: dispatchedPlan.resolved.connectionId, providerId: dispatchedPlan.resolved.providerId, kind: snapshot.providerRoute?.credentialKey ? 'browser-api-key' : 'sillytavern-proxy', enabled: true };
    return { plan: dispatchedPlan, snapshot, messages, connection };
}

const sceneGenerationDispatchContexts = new WeakMap();
const privateGenerationCredentials = new WeakMap();
const privateRecoveryIds = new WeakMap();

function createSceneGenerationPlanAdapter({ references }) {
    sceneGenerationDispatchContexts.set(references.plan, references);
    return references.plan;
}

async function dispatchSceneGenerationPlan(dispatchedPlan, signal, execution = {}) {
    const context = sceneGenerationDispatchContexts.get(dispatchedPlan);
    if (!context) throw new Error('Scene generation dispatch context is unavailable.');
    const originalPlan = dispatchedPlan;
    const { snapshot, connection } = context;
    let { messages } = context;
    const privateExecution = privateGenerationCredentials.get(snapshot.settingsSnapshot);
    if (!privateExecution) throw new Error('Private generation execution context is unavailable.');
    let activeCredential = privateExecution.apiKey;
    try {
        if (snapshot.correction && (privateReplayGuards.get(snapshot.settingsSnapshot) !== replayConfigurationState() || privateExecution.reverseProxy !== (oai_settings.reverse_proxy || ''))) throw new Error('Setup changed while preparing the correction. Reopen Adjust and submit again.');
        let descriptor=null;
        try { if (!snapshot.correction) descriptor=createReplayDescriptor(await replayDescriptorFor(dispatchedPlan,snapshot)); }
        catch { if(snapshot.request.source==='retry')throw replayReviewError(); const metadata=runOrigins.get(execution.runId);if(metadata)metadata.replayUnavailable=true; }
        if (m4Disposed || signal.aborted) throw Object.assign(new Error('Cancelled'),{name:'AbortError',code:'ABORTED',category:'cancelled'});
        if (snapshot.request.source==='retry' && ((privateReplayGuards.get(snapshot.settingsSnapshot)!==replayConfigurationState() || privateExecution.reverseProxy!==(oai_settings.reverse_proxy || '')) || (!descriptor || !compareReplayDescriptor(snapshot.replayOriginal,descriptor).matches) || snapshot.planInput.target && !validateMessageTarget({target:snapshot.planInput.target,currentChatId:getContext().chatId,currentChat:getContext().chat}).safe)) {
            const origin=runOrigins.get(snapshot.request.originRunId);if(origin)origin.reviewRequired=true;
            throw replayReviewError();
        }
        // An opt-out during asynchronous fingerprinting must still remove bytes.
        const live=extension_settings[extensionName];
        const selected=dispatchedPlan.references.filter(ref => ref.role==='correction-source' ? true : ref.role==='host-avatar' ? live.use_avatars===true : live.use_previous_image===true);
        if (selected.length!==dispatchedPlan.references.length) {
            if (snapshot.request.source==='retry') throw replayReviewError();
            const assets=Object.fromEntries(selected.map(ref=>[ref.assetId,dispatchedPlan.referenceAssets[ref.assetId]]));
            const omitted=dispatchedPlan.references.filter(ref=>!selected.includes(ref)).map(candidate=>({candidate,reason:'disabled-before-dispatch'}));
            const input={...dispatchedPlan,references:selected,referencePlan:{selected,omitted},referenceOmissions:[...dispatchedPlan.referenceOmissions,...omitted],canonSnapshot:{references:[],assets}};
            const next=createGenerationPlan(input);messages=buildGenerationMessages(next,assets);
            dispatchedPlan=createGenerationPlan({...input,messages});
            const selectedIds=new Set(selected.map(ref=>ref.id));if(descriptor)descriptor={...descriptor,references:descriptor.references.filter(ref=>selectedIds.has(ref.id))};
        }
        if (snapshot.request.source==='retry' && runOrigins.get(snapshot.request.originRunId)?.chatKey!==activeRunChatKey()) throw replayReviewError();
        if(descriptor) {
            try { replayStore.begin(execution.runId,descriptor);const metadata=runOrigins.get(execution.runId);if(metadata)metadata.hadReplay=true; }
            catch { if(snapshot.request.source==='retry')throw replayReviewError();const metadata=runOrigins.get(execution.runId);if(metadata)metadata.replayUnavailable=true; }
        }
        lastGenerationPlanInspection=rememberSafePlan(execution.runId, dispatchedPlan, [activeCredential,privateExecution.apiKey,privateExecution.reverseProxy]);
        if(['retry','correction'].includes(snapshot.request.source)) activeCredential=getProviderApiKey(extension_settings[extensionName],dispatchedPlan.resolved.providerId);
        execution.telemetry?.record('host-post','started');
        const detailArtifactId = privateRecoveryIds.get(snapshot.settingsSnapshot);
        const waitingRecord = recordActualGeneration(dispatchedPlan, {}, detailArtifactId || '', {activeSecrets:[activeCredential,privateExecution.apiKey,privateExecution.reverseProxy],provider:snapshot.providerRoute.provider.label,requestedImageSize:snapshot.settingsSnapshot.image_size,requestedAspectRatio:snapshot.settingsSnapshot.aspect_ratio});
        rememberGenerationRecord(detailArtifactId, {...waitingRecord,result:'requesting',references:{used:[],omitted:[...waitingRecord.references.omitted,...waitingRecord.references.used.map(ref=>({...ref,reason:'request-not-confirmed'}))]}});
        const generated = await dispatchProviderRoute({
            plan: dispatchedPlan,
            connection,
            signal,
            transportContext: {
                apiKey: activeCredential,
                messages,
                reverseProxy: privateExecution.reverseProxy,
                fetchImpl: fetch,
                getRequestHeaders,
                mapAspectRatioToSize: mapAspectRatioToImageSize,
                telemetry: execution.telemetry,
            },
        });
        execution.retainArtifact?.(generated);
        const generationRecord = recordActualGeneration(dispatchedPlan, generated, '', { activeSecrets:[activeCredential,privateExecution.apiKey,privateExecution.reverseProxy], provider: snapshot.providerRoute.provider.label, requestedImageSize: snapshot.settingsSnapshot.image_size, requestedAspectRatio: snapshot.settingsSnapshot.aspect_ratio });
        const recoveryId = privateRecoveryIds.get(snapshot.settingsSnapshot);
        if (recoveryId) {
            const record = { ...generationRecord, artifactId: recoveryId };
            pendingGenerationRecords.set(recoveryId, record); rememberGenerationRecord(recoveryId, record);
            // Ownership transfers to the bounded completed-generation preview cache
            // after a provider result, even when host persistence subsequently fails.
            const sent = adapterConsumesReferences(dispatchedPlan) ? dispatchedPlan.references : [];
            const previews = sent.map((ref, index) => ({ ...record.references.used[index], mimeType: dispatchedPlan.referenceAssets[ref.assetId]?.mimeType, imageData: dispatchedPlan.referenceAssets[ref.assetId]?.data }));
            try { referencePreviews.put(recoveryId, previews); } catch { /* Optional previews never block saving a paid result. */ }
        }
        if (snapshot.customConnection) {
                const currentSettings = extension_settings[extensionName];
                const currentStore = getCustomConnectionStore(currentSettings);
                const currentConnection = currentStore.connections[snapshot.customConnection.id];
                const currentModel = getProviderModelEntries(currentSettings, snapshot.customConnection.id).find(model => model.id === dispatchedPlan.resolved.modelId);
                const routeStillCurrent = currentConnection
                    && getCustomConnectionKey(currentSettings, currentConnection) === activeCredential
                    && customModelRouteRevision(currentConnection, currentModel) === customModelRouteRevision(snapshot.customConnection, dispatchedPlan.resolved.modelDefinition);
                const promoted = promoteCustomConnectionEvidence({
                    connection: snapshot.customConnection,
                    model: dispatchedPlan.resolved.modelDefinition,
                    evidence: currentStore.evidence[snapshot.customConnection.id],
                    decodedResult: generated,
                });
                const promotedModel = promoteCustomModelEvidence({
                    connection: snapshot.customConnection,
                    modelId: dispatchedPlan.resolved.modelId,
                    transportId: dispatchedPlan.resolved.transportId,
                    decodedResult: generated,
                });
                if (routeStillCurrent && promoted?.state === 'verified'
                    && promoted.revision === customModelRouteRevision(snapshot.customConnection, dispatchedPlan.resolved.modelDefinition)
                    && promotedModel?.revision === promoted.revision) {
                    currentSettings.custom_connections = migrateCustomConnections({
                        ...currentStore,
                        evidence: snapshot.customConnection.generationMethods ? currentStore.evidence : { ...currentStore.evidence, [snapshot.customConnection.id]: promoted },
                        modelEvidence: {
                            ...currentStore.modelEvidence,
                            [snapshot.customConnection.id]: {
                                ...currentStore.modelEvidence?.[snapshot.customConnection.id],
                                [dispatchedPlan.resolved.modelId]: promotedModel,
                            },
                        },
                    });
                    void enqueueGalleryWrite(saveSettings).catch(reportDeferredConnectionSettingsFailure);
                    renderCustomConnectionEditor();
                }
        }
        return generated && typeof generated === 'object'
            ? {
                ...generated,
                __cigSceneMetadata: createSceneArtifactMetadata(sanitizeDetailsTree(dispatchedPlan.scene, [...detailsSecrets(),activeCredential,privateExecution.apiKey,privateExecution.reverseProxy])),
                __cigGenerationRecord: generationRecord,
            }
            : generated;
    } catch (error) {
        const detailId = privateRecoveryIds.get(snapshot.settingsSnapshot);
        const detailRecord = sessionGenerationRecords.get(detailId);
        if (detailRecord?.result === 'requesting') rememberGenerationRecord(detailId, {...detailRecord,result:'failed'});
        if (error?.code==='REPLAY_REVIEW_REQUIRED') { const metadata=runOrigins.get(execution.runId);if(metadata)metadata.reviewRequired=true;throw error; }
        throw attachNormalizedProviderError(error, { providerId: dispatchedPlan.resolved.providerId, modelId: dispatchedPlan.resolved.modelId, activeSecrets: [activeCredential, privateExecution.apiKey, privateExecution.reverseProxy] });
    } finally {
        privateGenerationCredentials.delete(snapshot.settingsSnapshot);
        privateReplayGuards.delete(snapshot.settingsSnapshot);
        if (!m4Disposed && generationCoordinator.get(execution.runId)?.state==='cancelled') replayStore.complete(execution.runId);
        privateRecoveryIds.delete(snapshot.settingsSnapshot);
        sceneGenerationDispatchContexts.delete(originalPlan);
    }
}

const sceneGenerationKernel = createSceneGenerationKernel({
    capture: captureSceneGenerationRequest,
    collectReferences: collectSceneGenerationReferences,
    createCoordinationPlan: ({ snapshot }) => {
        const plan = createGenerationPlan(snapshot.planInput);
        if (!plan.target) return plan;
        const persistenceKey = JSON.stringify([snapshot.recoveryChat.groupId ? 'group' : 'character', snapshot.recoveryChat.requestBody]);
        return Object.freeze({ ...plan, persistenceKey, idempotencyKey: JSON.stringify([persistenceKey, plan.idempotencyKey]) });
    },
    createPlan: createSceneGenerationPlanAdapter,
    coordinateEarly: (_key, run, plan, {snapshot,request}) => {
        const execution = generationCoordinator.enqueue(plan, run);
        const prior = request.source==='retry' ? runOrigins.get(request.originRunId) : null;
        if (!runOrigins.has(execution.runId)) runOrigins.set(execution.runId,{chatKey:activeRunChatKey(),target:cloneSnapshot(request.target),source:prior?.source || request.source,
            destination:request.destination,sceneEdit:request.replaceScene === true,sender:request.sender || '',providerId:snapshot.planInput.resolved.providerId,label:redactLocalDetailsText(`${snapshot.providerRoute.provider.label || snapshot.planInput.resolved.providerId} · ${snapshot.planInput.resolved.modelId}`, detailsSecrets(), 240)});
        rememberSafePlan(execution.runId, plan, Object.values(privateGenerationCredentials.get(snapshot.settingsSnapshot) || {}));
        if (request.source === 'correction') { correctionDialog.close(); if (request.replaceScene) requestDetails.close(); imageViewer.close(); }
        updateGenerationCancellationControl();renderGenerationRuns();
        return execution;
    },
    dispatch: dispatchSceneGenerationPlan,
    generationKey: (request) => getGenerationKey(request.prompt, request.messageId ?? null, request.target ?? null),
    normalizeError: (error) => error?.code==='REPLAY_REVIEW_REQUIRED' ? error : attachNormalizedProviderError(error, { providerId: error?.providerId || 'unknown', modelId: error?.modelId }),
    artifactRecovery: {
        reserve: ({ snapshot, request, plan, runId }) => {
            const id = pendingArtifacts.reserve({ maxImageBytes: ARTIFACT_LIMITS.maxBytes, metadata: {
                prompt: projectRequestDetails({schema:1,scene:plan.prompt.messageContent || request.prompt},{activeSecrets:[...detailsSecrets(),...Object.values(privateGenerationCredentials.get(snapshot.settingsSnapshot) || {})]}).scene.slice(0,200), target: request.target || null, chat: snapshot.recoveryChat,
            } });
            const metadata=runOrigins.get(runId);if(metadata)metadata.artifactId=id;
            if (snapshot.trustedChatKey) artifactChatContexts.set(id, snapshot.trustedChatKey);
            while (artifactChatContexts.size > 256) artifactChatContexts.delete(artifactChatContexts.keys().next().value);
            privateRecoveryIds.set(snapshot.settingsSnapshot, id);
            pendingGenerationRecords.set(id, recordActualGeneration(plan, {}, id, { provider: snapshot.providerRoute.provider.label, requestedImageSize: snapshot.settingsSnapshot.image_size, requestedAspectRatio: snapshot.settingsSnapshot.aspect_ratio }));
            return id;
        },
        retain: (id, artifact) => pendingArtifacts.retain(id, artifact),
        release: id => pendingArtifacts.release(id),
        failed: id => { if (pendingArtifacts.getArtifact(id)) pendingArtifacts.setState(id, 'failed'); },
        deliver: (id, perform, options) => saveRecovery.deliver(id, perform, options),
    },
});
function galleryImageSource(item) {
    return item?.url || { imageData: item?.imageData, ...(item?.mimeType ? { mimeType: item.mimeType } : {}) };
}

function bindGalleryImage(img, item, { group = 'gallery', forceVisible = false } = {}) {
    const dispose = galleryImageViews.bind(img, item, { group, forceVisible });
    galleryImageDisposers.set(img, dispose);
    return dispose;
}

async function galleryItemToDataUrl(item, signal) {
    if (!item) return null;
    try {
        const artifact = await readHostImage(galleryImageSource(item), { kind: 'gallery', signal });
        return `data:${artifact.mimeType};base64,${artifact.imageData}`;
    } catch (error) {
        if (error?.name === 'AbortError') throw error;
        debugLog.warn('previous-image-unavailable');
        return null;
    }
}

async function addToGallery(imageData, prompt, messageId = null, existingPath = null, sourceMetadata = undefined) {
    const recovery = sourceMetadata?.attachmentStatus === 'not-attached';
    const settings = extension_settings[extensionName];

    if (!settings.gallery) {
        settings.gallery = [];
    }
    let previouslyRendered;

    // Store the image as a file and keep only its path + metadata in settings.json
    // (never base64). Reuse an already-saved file path when the caller has one.
    let url = existingPath;
    if (url) validateArtifactFilePath(url);
    if (!url) {
        try {
            url = validateArtifactFilePath(await saveBase64AsFile(imageData, extensionName, `cig_gallery_${Date.now()}`, rasterFileExtension(sourceMetadata?.mimeType)));
        } catch (error) {
            debugLog.error('gallery-save-failed');
            throw error;
        }
    }

    const galleryId = sourceMetadata?.galleryId || `gallery:${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const galleryChatId = sourceMetadata && Object.hasOwn(sourceMetadata, 'chatId') ? sourceMetadata.chatId : getContext().chatId || null;
    const insertedItem = {
        id: galleryId,
        url: url,
        prompt: (sourceMetadata?.generationRecord?.scene || projectRequestDetails({schema:1,scene:prompt},{activeSecrets:detailsSecrets()}).scene).slice(0,200),
        timestamp: Date.now(),
        messageId: messageId,
        ...(galleryChatId ? { chatId: galleryChatId } : {}),
        // Ownership comes from admission, never the chat active when a late save finishes.
        ...(galleryChatId && typeof sourceMetadata?.chatKey === 'string' && sourceMetadata.chatKey ? { chatKey: sourceMetadata.chatKey } : {}),
        ...(sourceMetadata?.mimeType ? { mimeType: sourceMetadata.mimeType } : {}),
        ...(sourceMetadata ? { sourceMetadata: { ...sourceMetadata, ...(sourceMetadata.generationRecord ? { generationRecord: { ...sourceMetadata.generationRecord, artifactId: galleryId, result: 'saved-to-gallery' } } : {}) } } : {}),
    };
    const mutateGallery = () => {
        previouslyRendered = [...settings.gallery];
        const previousIndex = settings.gallery.findIndex(item => item?.id === galleryId);
        if (previousIndex >= 0) settings.gallery.splice(previousIndex, 1);
        settings.gallery.unshift(insertedItem);

        const trimmed = stageGalleryMutation({ settings, kind: 'trim', limit: MAX_GALLERY_SIZE });
        settings.gallery = trimmed.gallery;
        settings.legacy_gallery_archive = trimmed.archive;
    };

    if (recovery) {
        try { await persistArtifactGalleryRecord(galleryId, url, mutateGallery); }
        catch (error) {
            // Keep the saved file visible for manual recovery even if settings storage failed.
            $('#cig_preview_image').attr('src', url);
            $('#cig_preview_container').prop('hidden', false);
            throw error;
        }
    } else await enqueueGalleryWrite(async () => { mutateGallery(); await saveSettings(); });
    if (canIncrementallyPrependGalleryItem({ previouslyRendered, gallery: settings.gallery, insertedItem })) {
        galleryRenderState.add(insertedItem);
    } else {
        galleryRenderState.markDirty();
        galleryRenderState.refresh();
    }
    if (sourceMetadata?.attachmentStatus==='not-attached') { for (const metadata of runOrigins.values()) if(metadata.artifactId===galleryId)metadata.savedToGallery=true; }
    renderGenerationRuns();
    return insertedItem;
}

function createGalleryTile(item, index) {
    const safePrompt = projectRequestDetails({schema:1,scene:item?.sourceMetadata?.generationRecord?.scene || item?.prompt || ''},{activeSecrets:detailsSecrets()}).scene.slice(0,200);
    const thumb = $('<div class="cig_gallery_item"></div>')
        .attr('data-index', index)
        .attr('title', safePrompt);
    const preview = $('<button type="button" class="cig_gallery_preview" aria-label="View generated image">')
        .attr('data-index', index)
        .attr('title', 'View generated image');
    const image = $('<img>').attr({
        alt: safePrompt ? `Generated image: ${safePrompt}` : 'Generated image',
        loading: 'lazy',
        decoding: 'async',
    }).appendTo(preview);
    bindGalleryImage(image[0], item);
    preview.appendTo(thumb);
    const overlay = $('<div class="cig_gallery_item_overlay"></div>');
    $('<button type="button" class="cig_gallery_action cig_gallery_delete" title="Remove from Gallery" aria-label="Remove from Gallery">')
        .attr('data-index', index)
        .append($('<i class="fa-solid fa-trash" aria-hidden="true"></i>'))
        .appendTo(overlay);
    overlay.appendTo(thumb);
    return thumb;
}

function reindexGalleryTiles() {
    const tiles = $('#cig_gallery_container .cig_gallery_item').toArray().map((tile) => ({
        tile,
        actions: $(tile).find('.cig_gallery_preview, .cig_gallery_remember, .cig_gallery_delete').toArray(),
    }));
    reindexGalleryTileActionTargets(tiles, (target, tileIndex) => $(target).attr('data-index', tileIndex));
}

function prependGalleryItem(item) {
    const container = $('#cig_gallery_container');
    $('#cig_gallery_empty').hide();
    container.prepend(createGalleryTile(item, 0));
    reindexGalleryTiles();
}

function removeGalleryTile(index) {
    if (!galleryIsVisible() || galleryRenderState.isDirty()) {
        galleryRenderState.markDirty();
        return false;
    }
    const tile = $('#cig_gallery_container .cig_gallery_item').eq(index);
    if (!tile.length) {
        galleryRenderState.markDirty();
        return false;
    }
    tile.find('img').each((_index, img) => galleryImageDisposers.get(img)?.());
    tile.remove();
    const gallery = extension_settings[extensionName]?.gallery || [];
    $('#cig_gallery_empty').toggle(gallery.length === 0);
    reindexGalleryTiles();
    return true;
}

function renderGallery() {
    galleryImageViews.clear('gallery');
    const visible = true;
    $('#cig_gallery').prop('hidden', !visible);
    if (!visible) return;
    const settings = extension_settings[extensionName];
    const gallery = settings.gallery || [];
    const container = $('#cig_gallery_container');
    const emptyMsg = $('#cig_gallery_empty');

    container.empty();

    if (gallery.length === 0) {
        emptyMsg.show();
        return;
    }

    emptyMsg.hide();

    for (let i = 0; i < gallery.length; i++) {
        container.append(createGalleryTile(gallery[i], i));
    }
}

function captureHostAppearanceContext(contextValue = getContext()) {
    const context = contextValue || {};
    const characters = Array.isArray(context.characters) ? context.characters : Object.values(context.characters || {});
    const character = context.characters?.[context.characterId] || characters.find((entry) => String(entry?.id || '') === String(context.characterId)) || null;
    const group = (Array.isArray(context.groups) ? context.groups : Object.values(context.groups || {})).find((entry) => String(entry.id) === String(context.groupId));
    const groupMembers = (group?.members || []).map((avatar) => characters.find((entry) => entry.avatar === avatar) || { avatar, name: avatar });
    const persona = { avatar: user_avatar, name: name1 || 'User', description: power_user.persona_description || '', kind: 'user' };
    const assetSources = {};
    for (const entry of [character, ...groupMembers].filter((item) => item?.avatar)) {
        assetSources[`character:${entry.avatar}`] = { url: `/characters/${encodeURIComponent(entry.avatar)}`, role: 'character', name: entry.name || context.name2 || 'Character' };
    }
    if (user_avatar) assetSources[`user:${user_avatar}`] = { url: getAvatarPath(user_avatar), role: 'user', name: persona.name };
    return cloneSnapshot({
        currentChatId: context.chatId,
        activeCharacter: character,
        persona,
        groupMembers,
        activeCharacterAvatar: character?.avatar || '',
        personaAvatar: user_avatar || '',
        groupCharacterAvatars: groupMembers.map((entry) => entry?.avatar).filter(Boolean),
        assetSources,
    });
}

function normalizeScenePendingStore(value) {
    const pending = value?.pending;
    return pending && typeof pending === 'object' && !Array.isArray(pending)
        ? { schema: 1, pending: { ...pending } }
        : { schema: 1, pending: {} };
}

function queueScenePending(value, entry) {
    const store = normalizeScenePendingStore(value);
    const next = queueScenePendingRecord(store, entry);
    if (!next) throw new Error('The pending scene target could not be confirmed.');
    return next;
}

function removeScenePending(value, entry) {
    const store = normalizeScenePendingStore(value);
    return removeScenePendingRecord(store, entry) || store;
}

function currentSceneRetryCapture(entry) {
    const context = getContext();
    if (String(entry?.chatId || '') !== String(context.chatId || '') || !entry?.target?.requestBody) return null;
    if (!validateMessageTarget({ target: entry.target, currentChatId: context.chatId, currentChat: context.chat }).safe) return null;
    const groupId = context.groupId || null;
    if ((entry.target.groupId || null) !== groupId) return null;
    const expected = groupId ? { id: context.chatId } : { avatar_url: context.characters?.[context.characterId]?.avatar, file_name: context.chatId };
    const body = entry.target.requestBody;
    if (Object.keys(body).length !== Object.keys(expected).length || !Object.keys(expected).every(key => typeof expected[key] === 'string' && Object.hasOwn(body, key) && body[key] === expected[key])) return null;
    return { chatId: context.chatId, epoch: chatLifecycleEpoch.capture(), groupId, requestBody: expected };
}

function chatPersistenceKey(identity) {
    return JSON.stringify(identity.groupId ? ['group', String(identity.groupId), identity.requestBody?.id] : ['character', identity.requestBody?.avatar_url, identity.requestBody?.file_name]);
}

function scheduleSceneStatePendingRetry(entry, { reset = false } = {}) {
    if (!entry) return false;
    try { if (JSON.stringify(entry).length > 64 * 1024) return false; } catch { return false; }
    const capture = currentSceneRetryCapture(entry);
    if (!capture) return false;
    const key = chatPersistenceKey(capture);
    const previous = sceneRetryEntries.get(key);
    const changed = previous && !findScenePendingRecord(extension_settings[extensionName]?.scene_state_pending, previous.expected);
    const admitted = reset || changed ? sceneStateRetries.reset(key) : sceneStateRetries.schedule(key);
    if (admitted && (!previous || reset || changed)) sceneRetryEntries.set(key, { expected: cloneSnapshot(entry), capture });
    return admitted;
}

async function attemptPendingSceneState(key) {
    const record = sceneRetryEntries.get(key);
    if (!record) return { status: 'nothing-to-do' };
    const outcome = await enqueueChatWrite(key, async () => {
        const settings = extension_settings[extensionName];
        const found = findScenePendingRecord(settings.scene_state_pending, record.expected);
        if (!found) return { status: 'stale' };
        const entry = { ...cloneSnapshot(found.entry), epoch: record.capture.epoch };
        const activeScene = chat_metadata[SCENE_STATE_METADATA_KEY];
        const currentState = JSON.stringify(activeScene ?? null);
        if (activeScene && currentState !== JSON.stringify(entry.state)
            && (!Object.hasOwn(entry, 'baselineState') || currentState !== JSON.stringify(entry.baselineState))) return { status: 'stale' };
        const isCurrent = () => chatCaptureIsCurrent(record.capture) && Boolean(currentSceneRetryCapture(entry))
            && (record.completed || Boolean(findScenePendingRecord(settings.scene_state_pending, record.expected)));
        if (!isCurrent()) return { status: 'stale' };
        return persistAcceptedSceneState({
            pending: entry, isCurrent,
            getState: () => chat_metadata[SCENE_STATE_METADATA_KEY],
            setState: state => { chat_metadata[SCENE_STATE_METADATA_KEY] = cloneSnapshot(state); },
            savePending: async value => {
                const next = queueScenePendingRecord(settings.scene_state_pending, value, record.expected);
                if (!next) throw new Error('The pending scene record changed.');
                settings.scene_state_pending = next;
                record.expected = cloneSnapshot(value);
                await enqueueGalleryWrite(saveSettings);
            },
            saveChat: async () => { await saveChatConditional(); return { saved: true }; },
            readback: verifyPersistedSceneState,
            removePending: async value => {
                const next = removeScenePendingRecord(settings.scene_state_pending, value);
                if (!next) throw new Error('The pending scene record changed.');
                settings.scene_state_pending = next;
                record.completed = true;
                await enqueueGalleryWrite(saveSettings);
            },
        });
    });
    if (['confirmed', 'stale', 'nothing-to-do'].includes(outcome?.status) && sceneRetryEntries.get(key) === record) sceneRetryEntries.delete(key);
    return outcome;
}

function retireSupersededScenePending(identity) {
    const settings = extension_settings[extensionName];
    let store = normalizeScenePendingStore(settings.scene_state_pending);
    let changed = false;
    for (const entry of Object.values(store.pending)) {
        if (!scenePendingRecordKey(entry)) continue;
        const entryIdentity = { groupId: entry.target.groupId, requestBody: entry.target.requestBody };
        if (chatPersistenceKey(entryIdentity) !== chatPersistenceKey(identity)) continue;
        const next = removeScenePendingRecord(store, entry);
        if (next) { store = next; changed = true; }
    }
    if (!changed) return;
    settings.scene_state_pending = store;
    sceneStateRetries.cancel(chatPersistenceKey(identity));
    sceneRetryEntries.delete(chatPersistenceKey(identity));
    void enqueueGalleryWrite(saveSettings).catch(reportDeferredSettingsFailure);
}

function reportDeferredSettingsFailure() { debugLog.warn('recovery-deferred'); }
function reportDeferredConnectionSettingsFailure() { toastr.info('Connection verification could not be saved.', 'Context Image Generation'); }

async function verifyPersistedSceneState(entry) {
    try {
        const target = entry?.target || {};
        const groupId = target.groupId || null;
        const endpoint = groupId ? '/api/chats/group/get' : '/api/chats/get';
        const requestBody = target.requestBody;
        if (!requestBody) return { status: 'indeterminate' };
        const read = await readHostArtifactJson({ endpoint, body: requestBody, getHeaders: getRequestHeaders });
        if (read.status !== 'confirmed') return { status: 'indeterminate' };
        const payload = read.payload;
        const header = Array.isArray(payload) ? payload[0] : payload;
        const stored = header?.chat_metadata?.[SCENE_STATE_METADATA_KEY] ?? header?.metadata?.[SCENE_STATE_METADATA_KEY];
        const expected = entry.state || null;
        const stable = (value) => JSON.stringify(value ?? null);
        return { status: stable(stored) === stable(expected) ? 'confirmed' : 'confirmed-absent', state: stored || null };
    } catch (error) {
        return { status: 'indeterminate', error };
    }
}

async function persistSceneStateForAttachment(result, target, epoch) {
    const sceneState = result?.__cigSceneState;
    if (!sceneState || !target?.chatId || !Number.isInteger(target.messageId)) return { saved: true, status: 'not-applicable' };
    const captured = { chatId: target.chatId, epoch };
    const pending = createSceneStatePending({
        chatId: target.chatId,
        epoch,
        state: sceneState,
        target: { ...target, groupId: getContext().groupId || null, requestBody: getContext().groupId ? { id: target.chatId } : { avatar_url: getContext().characters?.[getContext().characterId]?.avatar, file_name: target.chatId } },
    });
    pending.baselineState = cloneSnapshot(chat_metadata[SCENE_STATE_METADATA_KEY] ?? null);
    const settings = extension_settings[extensionName];
    const outcome = await persistAcceptedSceneState({
        pending,
        isCurrent: (entry) => chatCaptureIsCurrent({ chatId: entry.chatId, epoch: entry.epoch })
            && validateMessageTarget({ target: entry.target, currentChatId: getContext().chatId, currentChat: getContext().chat }).safe,
        getState: () => chat_metadata[SCENE_STATE_METADATA_KEY],
        setState: (state) => { chat_metadata[SCENE_STATE_METADATA_KEY] = cloneSnapshot(state); },
        savePending: async (entry) => {
            settings.scene_state_pending = queueScenePending(settings.scene_state_pending, entry);
            await saveSettings();
        },
        saveChat: async (result) => {
            await saveChatConditional();
            return { saved: true };
        },
        readback: verifyPersistedSceneState,
        removePending: async (entry) => {
            settings.scene_state_pending = removeScenePending(settings.scene_state_pending, entry);
            await saveSettings();
        },
        scheduleRetry: () => scheduleSceneStatePendingRetry(pending),
    });
    if (outcome.status === 'stale') return { saved: false, reason: 'chat-changed' };
    return { saved: true, sceneStateStatus: outcome.status, captured };
}

async function resumePendingSceneState({ reset = false } = {}) {
    const settings = extension_settings[extensionName];
    const store = normalizeScenePendingStore(settings.scene_state_pending);
    const entries = Object.values(store.pending).filter(entry => findScenePendingRecord(store, entry));
    let scheduled = 0;
    for (const entry of entries) if (scheduleSceneStatePendingRetry(entry, { reset })) scheduled++;
    return { status: scheduled ? 'scheduled' : 'nothing-to-do', scheduled };
}

async function saveChatForCapturedTarget(captured, target) {
    if (!chatCaptureIsCurrent(captured)) return { saved: false, reason: 'chat-changed' };
    const chatData = cloneSnapshot(getContext().chat || target?.chatData || []);
    const metadata = cloneSnapshot(chat_metadata || target?.metadata || {});
    if (target?.groupId) await saveGroupChat(target.groupId, true);
    else await saveChat({ chatName: target?.requestBody?.file_name, withMetadata: metadata, chatData });
    return chatCaptureIsCurrent(captured) ? { saved: true, target } : { saved: false, reason: 'chat-changed' };
}

function chatCaptureIsCurrent(captured) {
    return getContext().chatId === captured.chatId && chatLifecycleEpoch.isCurrent(captured.epoch);
}

function preserveWandSelection(event) {
    const element = event.target?.closest?.('.mes');
    if (!element || event.target.closest('.mes_text')) {
        pendingWandSelection = null;
        return;
    }
    const context = getContext();
    const messageId = Number(element.getAttribute('mesid'));
    const message = context.chat[messageId];
    if (!message) {
        pendingWandSelection = null;
        return;
    }
    const captured = captureWandGenerationInput({
        chatId: context.chatId, messageId, message, messageElement: element,
        selection: document.getSelection?.(),
    });
    if (captured.focusText) {
        pendingWandSelection = { ...captured, epoch: chatLifecycleEpoch.capture() };
    } else if (pendingWandSelection?.target.messageId !== messageId
        || !chatLifecycleEpoch.isCurrent(pendingWandSelection.epoch)
        || !validateMessageTarget({ target: pendingWandSelection.target, currentChatId: context.chatId, currentChat: context.chat }).safe) {
        pendingWandSelection = null;
    }
}

async function cigMessageButton($icon, { captureSelection = true, generationInput = null, generate } = {}) {
    const context = getContext();

    if ($icon.hasClass('cig_busy')) {
        debugLog.info('generation-duplicate');
        return;
    }

    const messageElement = $icon.closest('.mes');
    const messageId = Number(messageElement.attr('mesid'));
    const message = generationInput?.message || context.chat[messageId];

    if (!message) {
        debugLog.error('message-target-missing');
        return;
    }

    const prompt = message.mes;
    if (!prompt) {
        toastr.warning('No message content to generate from.', 'Context Image Generation');
        return;
    }

    const charName = (!message.is_user && message.name) || context.name2 || 'Character';
    const userName = name1 || 'User';
    const sender = message.is_user ? `{{user}} (${userName})` : `{{char}} (${charName})`;
    const capturedInput = generationInput || captureWandGenerationInput({
        chatId: context.chatId,
        messageId,
        message,
        messageElement: messageElement[0],
        selection: captureSelection ? document.getSelection?.() : null,
        sender,
        captureSelection,
    });
    if (!generationInput && captureSelection && !capturedInput.focusText
        && pendingWandSelection?.target.messageId === messageId
        && chatLifecycleEpoch.isCurrent(pendingWandSelection.epoch)
        && validateMessageTarget({ target: pendingWandSelection.target, currentChatId: context.chatId, currentChat: context.chat }).safe) {
        capturedInput.focusText = pendingWandSelection.focusText;
    }
    pendingWandSelection = null;
    const attachmentLifecycleEpoch = chatLifecycleEpoch.capture();

    setBusyState($icon, true, { busyClass: 'cig_busy', busyTitle: 'Generating image…' });
    $icon.removeClass('fa-wand-magic-sparkles').addClass('fa-spinner fa-spin');

    try {
        const attached = await generate({
            prompt,
            sender,
            messageId,
            focusText: capturedInput.focusText,
            target: capturedInput.target,
            lifecycleEpoch: attachmentLifecycleEpoch,
        });
    } catch (error) {
        showGenerationError(error);
    } finally {
        setBusyState($icon, false, { busyClass: 'cig_busy' });
        $icon.removeClass('fa-spinner fa-spin').addClass('fa-wand-magic-sparkles');
    }
}

function createMessageDeliveryDependencies(request, recoveryId) {
    const effectiveTarget = request.target;
    const messageId = request.messageId;
    const attachmentLifecycleEpoch = request.lifecycleEpoch;
    let currentMessageElement = null;

    return {
        saveImage: async (imageData, { mimeType } = {}) => {
            const fileName = recoveryId ? `cig_${recoveryId}` : `cig_${Date.now()}`;
            const filePath = validateArtifactFilePath(await saveBase64AsFile(imageData, extensionName, fileName, rasterFileExtension(mimeType)));
            if (recoveryId) pendingArtifacts.checkpoint(recoveryId, { filePath });
            debugLog.info('image-saved');
            return filePath;
        },
        getCurrentTarget: () => {
            if (!chatLifecycleEpoch.isCurrent(attachmentLifecycleEpoch)) return { safe: false, reason: 'chat-changed' };
            const currentContext = getContext();
            const validation = validateMessageTarget({
                target: effectiveTarget,
                currentChatId: currentContext.chatId,
                currentChat: currentContext.chat,
            });
            if (!validation.safe) return validation;
            currentMessageElement = $(`.mes[mesid="${messageId}"]`);
            if (currentMessageElement.length === 0) return { safe: false, reason: 'unavailable' };
            return validation;
        },
        appendMedia: ({ result, filePath: savedPath, prompt: sourcePrompt, message: currentMessage }) => {
            const previousExtra = currentMessage.extra && typeof currentMessage.extra === 'object'
                ? {
                    ...currentMessage.extra,
                    ...(Array.isArray(currentMessage.extra.media) ? { media: [...currentMessage.extra.media] } : {}),
                }
                : null;
            if (!currentMessage.extra || typeof currentMessage.extra !== 'object') {
                currentMessage.extra = {};
            }
            if (!Array.isArray(currentMessage.extra.media)) {
                currentMessage.extra.media = [];
            }
            if (!currentMessage.extra.media_display) {
                currentMessage.extra.media_display = MEDIA_DISPLAY.GALLERY;
            }

            currentMessage.extra.media.push({
                url: savedPath,
                type: MEDIA_TYPE.IMAGE,
                title: (result.__cigGenerationRecord?.scene || projectRequestDetails({schema:1,scene:sourcePrompt},{activeSecrets:detailsSecrets()}).scene).slice(0,100),
                source: MEDIA_SOURCE.GENERATED,
                cig_owner: extensionName,
                ...(recoveryId ? { cig_artifact_id: recoveryId } : {}),
                ...(result.__cigGenerationRecord ? { cig_generation_record: { ...cloneSnapshot(result.__cigGenerationRecord), artifactId: recoveryId || '', result: 'attached' } } : {}),
                ...(result.__cigSceneMetadata ? { cig_scene_inspection: cloneSnapshot(result.__cigSceneMetadata) } : {}),
            });
            currentMessage.extra.media_index = currentMessage.extra.media.length - 1;
            currentMessage.extra.inline_image = true;
            appendMediaToMessage(currentMessage, currentMessageElement, SCROLL_BEHAVIOR.KEEP);
            scheduleImageArrowConfiguration({
                schedule: (callback) => setTimeout(callback, 0),
                reconfigure: () => configureCigImageArrows(currentMessageElement),
            });
            return () => {
                // Remove only this attempt's media, preserving concurrent host edits.
                const media = currentMessage.extra?.media;
                if (Array.isArray(media)) {
                    const index = media.findIndex(item => recoveryId && item?.cig_artifact_id === recoveryId);
                    if (index >= 0) media.splice(index, 1);
                    currentMessage.extra.media_index = Math.max(0, Math.min(Number(currentMessage.extra.media_index) || 0, media.length - 1));
                }
                const active = getContext();
                if (active.chatId === effectiveTarget.chatId && active.chat?.[messageId] === currentMessage) {
                    appendMediaToMessage(currentMessage, currentMessageElement, SCROLL_BEHAVIOR.KEEP);
                    scheduleImageArrowConfiguration({ schedule: callback => setTimeout(callback, 0), reconfigure: () => configureCigImageArrows(currentMessageElement) });
                }
            };
        },
        saveChat: async (result) => {
            const saveEpoch = attachmentLifecycleEpoch;
            const beforeSave = validateMessageTarget({
                target: effectiveTarget,
                currentChatId: getContext().chatId,
                currentChat: getContext().chat,
            });
            if (!beforeSave.safe || !chatLifecycleEpoch.isCurrent(saveEpoch)) {
                return beforeSave.safe ? { safe: false, reason: 'chat-changed' } : beforeSave;
            }

            if (!recoveryId) return persistSceneStateForAttachment(result, effectiveTarget, saveEpoch);
            const previousState = chat_metadata[SCENE_STATE_METADATA_KEY];
            const appliedState = result?.__cigSceneState ? cloneSnapshot(result.__cigSceneState) : null;
            if (appliedState) chat_metadata[SCENE_STATE_METADATA_KEY] = appliedState;
            try {
                await saveChatConditional();
                const stored = pendingArtifacts.list().find(entry => entry.id === recoveryId);
                const metadata = pendingArtifacts.getMetadata(recoveryId);
                const receipt = await verifyArtifactReceipt({ kind: 'message', id: recoveryId, url: stored?.filePath, chat: metadata.chat, target: effectiveTarget, getHeaders: getRequestHeaders, expectedSceneState: appliedState || undefined });
                if (receipt.status === 'confirmed') {
                    if (appliedState) {
                        sceneStateRetries.cancel(chatPersistenceKey(metadata.chat));
                        sceneRetryEntries.delete(chatPersistenceKey(metadata.chat));
                        if (receipt.sceneStateConfirmed) retireSupersededScenePending(metadata.chat);
                    }
                    return { saved: true };
                }
            } catch {
                // A failed or unconfirmed host write falls back to the retained image.
            }
            if (appliedState && chatLifecycleEpoch.isCurrent(saveEpoch) && chat_metadata[SCENE_STATE_METADATA_KEY] === appliedState) {
                if (previousState === undefined) delete chat_metadata[SCENE_STATE_METADATA_KEY];
                else chat_metadata[SCENE_STATE_METADATA_KEY] = previousState;
            }
            return { saved: false, reason: 'chat-save-unconfirmed' };

        },
        addToGallery,
        notify: (messageText) => toastr.info(messageText, 'Context Image Generation'),
        rollbackMedia: (rollback) => rollback?.(),
    };
}

const wandGenerationDelivery = {
    deliver: result => {
        const identity = pendingArtifacts.getMetadata(result.artifact.__cigRecoveryId).chat;
        return enqueueChatWrite(chatPersistenceKey(identity), () => createMessageDeliveryAdapter(createMessageDeliveryDependencies(result.request, result.artifact.__cigRecoveryId)).deliver(result));
    },
};

function isCigOwnedMedia(media) {
    return media?.cig_owner === extensionName
        || (typeof media?.url === 'string' && media.url.includes(extensionName));
}

function activeMediaForMessage(message) {
    const media = message?.extra?.media;
    if (!Array.isArray(media) || media.length === 0) return null;
    const rawIndex = Number(message.extra.media_index);
    const index = Number.isInteger(rawIndex)
        ? Math.max(0, Math.min(rawIndex, media.length - 1))
        : media.length - 1;
    return { media, index, item: media[index] };
}

function imageNavigationContext(messageElement) {
    const messageId = Number(messageElement?.attr('mesid'));
    const context = getContext();
    const message = context.chat?.[messageId];
    const activeMedia = activeMediaForMessage(message);
    if (!Number.isInteger(messageId) || !activeMedia || !isCigOwnedMedia(activeMedia.item)) return null;
    return { context, message, messageId, messageElement, ...activeMedia };
}

function cigImageArrows(messageElement) {
    return messageElement.find('.mes_img_swipe_left, .mes_img_swipe_right');
}

function configureCigImageArrows(messageElement) {
    renderGenerationRuns();
    configureCigViewerButton(messageElement);
    if (!imageNavigationContext(messageElement)) return;
    messageElement.find('.mes_img_swipe_left')
        .attr({ tabindex: '0', role: 'button', title: 'Previous image', 'aria-label': 'Previous image' })
        .addClass('cig_image_navigation');
    messageElement.find('.mes_img_swipe_right')
        .attr({ tabindex: '0', role: 'button', title: 'Next image', 'aria-label': 'Next image' })
        .addClass('cig_image_navigation');
    cigImageArrows(messageElement)
        .off('keydown.cigImageNavigation')
        .on('keydown.cigImageNavigation', onCigImageArrowKeydown);
}

function stopImageNavigationEvent(event) {
    event.preventDefault();
    event.stopPropagation();
}

function resolveCigImageGestureContext(event) {
    const target = event.target instanceof Element ? event.target : null;
    const image = target?.closest('.mes_img');
    const mediaContainer = image?.closest('.mes_img_container, .mes_media_container');
    const messageElement = mediaContainer ? $(mediaContainer).closest('.mes') : $();
    if (!messageElement.length) return null;
    return imageNavigationContext(messageElement);
}

function onCigImageGesture(event) {
    const navigation = resolveCigImageGestureContext(event);
    if (!navigation) return;
    configureCigImageArrows(navigation.messageElement);
    handleImageGesture({
        event,
        gesturesEnabled: power_user.gestures !== false,
        resolveArrow: (direction) => navigation.messageElement.find(direction === 'next'
            ? '.mes_img_swipe_right'
            : '.mes_img_swipe_left')[0],
    });
}

function onCigImageArrowClick(event) {
    const target = event.target instanceof Element ? event.target.closest('.mes_img_swipe_left, .mes_img_swipe_right') : null;
    if (!target) return;
    const messageElement = $(target).closest('.mes');
    const navigation = imageNavigationContext(messageElement);
    if (!navigation) return;

    configureCigImageArrows(messageElement);
    handleImageArrowNavigation({
        owned: true,
        event,
        direction: target.classList.contains('mes_img_swipe_right') ? 'next' : 'previous',
        currentIndex: navigation.index,
        mediaLength: navigation.media.length,
        schedule: (callback) => setTimeout(callback, 0),
        reconfigure: () => configureCigImageArrows(messageElement),
    });
}

function onCigImageArrowKeydown(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const target = event.target instanceof Element ? event.target.closest('.cig_image_navigation') : null;
    if (!target) return;
    stopImageNavigationEvent(event);
    target.click();
}

const slashGenerationDelivery = createPreviewGalleryDeliveryAdapter({
    addToGallery: async (artifact, plan) => {
        const imageDataUrl = `data:${artifact.mimeType};base64,${artifact.imageData}`;
        const id = artifact.__cigRecoveryId;
        const admittedChat = id ? pendingArtifacts.getMetadata(id)?.chat : null;
        if (id) {
            if (!pendingGenerationRecords.has(id)) pendingGenerationRecords.set(id, recordActualGeneration(plan, artifact, id));
            await persistPendingToGallery(id);
        }
        else await addToGallery(artifact.imageData, plan.prompt.sourceMessage, null, null, { mimeType: artifact.mimeType });
        const previewRecord = pendingGenerationRecords.get(id) || sessionGenerationRecords.get(id) || recordActualGeneration(plan,artifact,id || '');
        previewArtifact = { record: previewRecord, source: imageDataUrl, artifactId: id || 'preview:generated', scene: previewRecord.scene, chatId: admittedChat?.chatId ?? plan.target?.chatId ?? null, ownershipChatKey: admittedChat?.chatKey || null, destination: 'preview-gallery' };
        return { url: imageDataUrl };
    },
    showPreview: (url) => {
        $('#cig_preview_image').attr('src', url);
        $('#cig_preview_container').prop('hidden', false);
    },
});
const productionGenerationEntrypoints = createProductionGenerationEntrypoints({
    kernel: sceneGenerationKernel,
    messageDelivery: wandGenerationDelivery,
    previewGalleryDelivery: slashGenerationDelivery,
    onMessageRendered: onCigMessageRendered,
});

async function slashCommandHandler(args, prompt, generate) {
    const trimmedPrompt = String(prompt).trim();

    if (!trimmedPrompt) {
        toastr.warning('Please provide a prompt for image generation.', 'Context Image Generation');
        return '';
    }

    try {
        return await generate(trimmedPrompt);
    } catch (error) {
        showGenerationError(error, 'Slash command generation');
    }

    return '';
}

function injectMessageButton(messageId) {
    const messageElement = $(`.mes[mesid="${messageId}"]`);
    if (messageElement.length === 0) return;

    configureCigViewerButton(messageElement);
    const extraButtons = messageElement.find('.extraMesButtons');
    if (extraButtons.length > 0 && extraButtons.find('.cig_message_gen').length === 0) {
        const cigButton = $(`
        <div title="Generate with Gemini 🍌"
             class="mes_button cig_message_gen fa-solid fa-wand-magic-sparkles"
             data-i18n="[title]Generate with Gemini 🍌">
        </div>
        `);

        const sdButton = extraButtons.find('.sd_message_gen');
        if (sdButton.length) {
            sdButton.after(cigButton);
        } else {
            extraButtons.prepend(cigButton);
        }
    }
}

function injectAllMessageButtons() {
    $('.mes').each(function () {
        const messageId = $(this).attr('mesid');
        if (messageId !== undefined) {
            injectMessageButton(Number(messageId));
        }
    });
}

function guardPendingGalleryChanges() {
    const message = uncertainGalleryMutation ? 'Restore the unconfirmed Gallery history before removing more images.' : pendingArtifacts.hasRetained() ? 'Save or discard unsaved images before clearing Gallery history.' : '';
    if (!message) return false;
    $('#cig_gallery_status').text(message);
    toastr.info(message, 'Context Image Generation');
    return true;
}

async function clearGallery() {
    if (galleryClearBusy) return;
    $('#cig_gallery_status').text('');
    if (guardPendingGalleryChanges()) return;
    galleryClearBusy = true;
    try {
        if (!await galleryClearConfirmation.confirm({opener:document.getElementById('cig_clear_gallery')})) return;
        if (guardPendingGalleryChanges()) return;
        $('#cig_gallery_status').text('Clearing Gallery history…');
        const result = await mutateGalleryHistory('clear');
        if (result) $('#cig_gallery_status').text(result.status === 'confirmed' ? 'Gallery history cleared. Saved files and chat images were kept.' : 'Gallery save could not be confirmed. Restore the previous history before leaving.');
    } catch {
        $('#cig_gallery_status').text('Could not clear Gallery history. Your saved image files were kept. Please try again.');
    } finally { galleryClearBusy = false; }
}

async function readGallerySettings() {
    const read = await readHostArtifactJson({ endpoint: '/api/settings/get', body: {}, getHeaders: getRequestHeaders });
    if (read.status !== 'confirmed') return null;
    const payload = read.payload;
    const host = typeof payload?.settings === 'string' ? JSON.parse(payload.settings) : payload?.settings || payload;
    return host?.extension_settings?.[extensionName] || null;
}

async function mutateGalleryHistory(kind, targetItem) {
    return enqueueGalleryWrite(async () => {
        if (guardPendingGalleryChanges()) return;
        const settings = extension_settings[extensionName];
        const staged = stageGalleryMutation({ settings, kind, targetItem });
        if (kind === 'delete' && !staged.removed.length) { toastr.info('This image changed or was already removed. Gallery history was kept.', 'Context Image Generation'); return; }
        const result = await persistGalleryMutation({ settings, staged,
            saveSettings: async candidate => { Object.assign(settings, candidate); await saveSettings(); },
            readSettings: readGallerySettings,
        });
        galleryRenderState.markDirty(); galleryRenderState.refresh();
        if (result.status !== 'confirmed') {
            uncertainGalleryMutation = result; $('#cig_gallery_restore').prop('hidden', false);
            toastr.info('Gallery save could not be confirmed. Restore the previous history before leaving this session.', 'Context Image Generation');
        }
        else toastr.success(kind === 'clear' ? 'Gallery cleared.' : 'Image removed from Gallery.', 'Context Image Generation');
        return result;
    });
}

function removeRetiredMessageSurfaces() {
    $('.cig_visible_canon, .cig_scene_inspection, .cig_continuity_shelf').remove();
}

function rememberSafePlan(runId, plan, activeSecrets = []) {
    const safe = sanitizeDetailsTree(inspectGenerationPlan(plan), [...detailsSecrets(),...activeSecrets]);
    safeRunPlanInspections.delete(runId); safeRunPlanInspections.set(runId,safe);
    while (safeRunPlanInspections.size > 32) safeRunPlanInspections.delete(safeRunPlanInspections.keys().next().value);
    return safe;
}

function detailsSecrets() {
    const settings = extension_settings[extensionName] || {};
    const values = input => input && typeof input === 'object' && !Array.isArray(input) ? Object.values(input) : [];
    return [...values(settings.provider_keys), ...values(settings.custom_connection_keys), settings.linkapi_key, oai_settings.reverse_proxy].filter(value => typeof value === 'string' && value);
}

function adapterConsumesReferences(plan) {
    return ['sillytavern-gemini-proxy','linkapi-gemini-native','host-chat-image'].includes(plan?.resolved?.transportId);
}

function sanitizeDetailsTree(value, secrets) {
    if (typeof value === 'string') return redactLocalDetailsText(value, secrets, 102400).replace(/https?:\/\/[^\s<>"']+/giu, '[redacted URL]');
    if (Array.isArray(value)) return value.map(item => sanitizeDetailsTree(item, secrets));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key,item]) => [key,sanitizeDetailsTree(item,secrets)]));
    return value;
}

function recordActualGeneration(plan, artifact = {}, id = '', labels = {}) {
    const actual = adapterConsumesReferences(plan) ? plan : { ...plan, references: [], referenceOmissions: [...(plan.referenceOmissions || []), ...(plan.references || []).map(candidate => ({candidate,reason:'transport-not-supported'}))] };
    const { activeSecrets = [], ...recordLabels } = labels;
    const secrets = [...detailsSecrets(), ...activeSecrets];
    const safe = value => sanitizeDetailsTree(value, secrets);
    const ref = value => ({id:safe(value?.id),role:safe(value?.role),label:safe(value?.label),identityId:safe(value?.identityId)});
    // Redact before the writer's field caps, including keys that cross a cap.
    const safePlan = { ...actual, originArtifactId:safe(actual.originArtifactId),originRunId:safe(actual.originRunId),
        prompt:{messageContent:safe(actual.prompt?.messageContent),sourceMessage:safe(actual.prompt?.sourceMessage)},
        resolved:{providerId:safe(actual.resolved?.providerId),modelId:safe(actual.resolved?.modelId),modelDefinition:{label:safe(actual.resolved?.modelDefinition?.label)}},
        options:sanitizeDetailsTree(actual.options || {},secrets), references:(actual.references || []).map(ref),
        referenceOmissions:(actual.referenceOmissions || []).map(item=>({...ref(item.candidate || item),reason:safe(item.reason)})) };
    return createGenerationRecord(safePlan, artifact, safe(id), sanitizeDetailsTree(recordLabels,secrets));
}

function rememberGenerationRecord(id, record) {
    if (!id) return;
    sessionGenerationRecords.delete(id); sessionGenerationRecords.set(id, record);
    while (sessionGenerationRecords.size > 32) sessionGenerationRecords.delete(sessionGenerationRecords.keys().next().value);
}

function openImageDetails(originToken, opener) {
    const origin = correctionOrigins.get(originToken);
    if (!origin || origin.chatKey !== activeRunChatKey()) return;
    requestDetails.open({ record: origin.record || null, artifactId: origin.artifactId, originToken, canGenerateScene:Boolean(origin.scene.trim()), deliveryStatus: origin.destination === 'message' ? 'Saved chat attachment' : 'Gallery image', activeSecrets: detailsSecrets(), opener });
}

function openMessageImageDetails(messageId, opener = document.activeElement) {
    const context = getContext(), message = context.chat?.[messageId];
    const media = activeMediaForMessage(message)?.item;
    if (!isCigOwnedMedia(media)) return;
    const item = viewerArtifactItem({source:media.url,record:media.cig_generation_record || null,scene:media.cig_generation_record?.scene || '',artifactId:media.cig_artifact_id || media.cig_generation_record?.artifactId || `chat:legacy:${messageId}`,destination:'message',target:{chatId:context.chatId,messageId,messageFingerprint:getMessageFingerprint(message)},sender:message.is_user ? `{{user}} (${name1 || 'User'})` : `{{char}} (${message.name || context.name2 || 'Character'})`,chatId:context.chatId});
    openImageDetails(item.originToken, opener);
}

function runAttachmentForDetails(run, origin, targetMessage) {
    if (!targetMessage || origin.savedToGallery || run?.state === 'stale') return null;
    const media = activeMediaForMessage(targetMessage)?.item;
    if (!isCigOwnedMedia(media)) return null;
    const artifactId = media.cig_artifact_id || media.cig_generation_record?.artifactId;
    // A failed inline attempt still describes the attachment displayed on its current message.
    return run?.state === 'failed' || (origin.artifactId && origin.artifactId === artifactId) ? media : null;
}

function runGenerationRecord(run, origin) {
    const id = origin.artifactId;
    if (!id) return null;
    const gallery = extension_settings[extensionName]?.gallery;
    const galleryRecord = (origin.savedToGallery || run?.state === 'stale' || origin.destination === 'preview-gallery')
        && Array.isArray(gallery) && gallery.find(item => item?.id === id)?.sourceMetadata?.generationRecord;
    return pendingGenerationRecords.get(id) || galleryRecord || sessionGenerationRecords.get(id);
}

function openRunDetails(runId) {
    const context = getContext();
    const origin = runOrigins.get(runId);
    if (!origin || origin.chatKey !== activeRunChatKey(context)) return;
    const run = generationCoordinator.get(runId);
    const target = validateMessageTarget({target:origin.target,currentChatId:context.chatId,currentChat:context.chat});
    if (target.safe && runAttachmentForDetails(run, origin, target.message)) {
        openMessageImageDetails(origin.target.messageId);
        return;
    }
    const record = runGenerationRecord(run, origin);
    const pending = pendingArtifacts.list().find(entry => entry.id === origin.artifactId);
    const deliveryStatus = pending ? (pending.state === 'save-indeterminate' ? 'Save status uncertain — image retained' : 'Not saved — image retained for recovery') : run?.state === 'stale' || origin.savedToGallery ? 'Saved to Gallery; not attached' : run?.state === 'completed' ? (origin.destination === 'message' ? 'Saved chat attachment' : 'Saved to Gallery') : 'No saved image confirmed';
    if (record) requestDetails.open({ record, artifactId: origin.artifactId, deliveryStatus, activeSecrets: detailsSecrets(), opener: document.activeElement });
}

function viewerArtifactItem(data) {
    const originToken = Object.freeze({});
    const scene = typeof data.scene === 'string' ? data.scene : '';
    correctionOrigins.set(originToken, Object.freeze({ ...data, scene, chatKey: activeRunChatKey(), contextualReferences: data.destination === 'message' || Boolean(data.ownershipChatKey && data.ownershipChatKey === galleryOwnershipChatKey()) || artifactChatContexts.get(data.artifactId) === activeRunChatKey() || Boolean(typeof data.source === 'string' && (getContext().chat || []).some(message => message?.extra?.media?.some(media => isCigOwnedMedia(media) && media.url === data.source))) }));
    return { source: data.source, prompt: projectRequestDetails({schema:1,scene:scene || data.displayPrompt || ''},{activeSecrets:detailsSecrets()}).scene, originToken };
}

function supportsCorrectionSource(settings) {
    const route = getSelectedModelRoute(settings);
    return Boolean(resolveRouteReferenceCapability(route) && (route.protocol === 'gemini-compatible' || ['sillyTavernGeminiProxy','sillytavern-gemini-proxy','linkapi-gemini-native','hostChatImage','host-chat-image'].includes(route.transportId)));
}

function openCorrection(originToken, opener) {
    const origin = correctionOrigins.get(originToken);
    if (!origin || origin.chatKey !== activeRunChatKey()) return;
    correctionDialog.open({ originId: originToken, hasScene: Boolean(origin.scene.trim()), canUseSource: Boolean(origin.source && supportsCorrectionSource(extension_settings[extensionName])),
        canGenerateCurrent: Boolean(origin.target && validateMessageTarget({target:origin.target,currentChatId:getContext().chatId,currentChat:getContext().chat}).safe), opener });
}

async function submitUpdatedScene({originToken,scene,signal}) {
    const origin = correctionOrigins.get(originToken);
    if (!origin || origin.chatKey !== activeRunChatKey() || correctionLocks.has(originToken)) throw new Error('Reopen image Details.');
    correctionLocks.add(originToken);
    try {
        return await productionGenerationEntrypoints.generateFromCorrection({originToken,admissionSignal:signal,destination:origin.destination,prompt:scene,replaceScene:true,useSource:false,target:origin.target || null,sender:origin.sender || '',messageId:origin.target?.messageId ?? null,lifecycleEpoch:chatLifecycleEpoch.capture()});
    } catch (error) { showGenerationError(error, 'Updated scene'); throw error; }
    finally { correctionLocks.delete(originToken); }
}

async function submitCorrection({ originId, change, useSource, signal }) {
    const origin = correctionOrigins.get(originId);
    if (!origin || origin.chatKey !== activeRunChatKey() || correctionLocks.has(originId)) throw new Error('Reopen the original image.');
    correctionLocks.add(originId);
    try {
        return await productionGenerationEntrypoints.generateFromCorrection({ originToken: originId, admissionSignal: signal, destination: origin.destination, prompt: change, useSource,
            target: origin.target || null, sender: origin.sender || '', messageId: origin.target?.messageId ?? null, lifecycleEpoch: chatLifecycleEpoch.capture() });
    } catch (error) { showGenerationError(error, 'Image adjustment'); throw error; }
    finally { correctionLocks.delete(originId); }
}

async function generateCurrentForCorrection({ originId }) {
    const origin = correctionOrigins.get(originId);
    if (!origin?.target || origin.chatKey !== activeRunChatKey() || !validateMessageTarget({target:origin.target,currentChatId:getContext().chatId,currentChat:getContext().chat}).safe) return;
    imageViewer.close();
    const button = $(`.mes[mesid="${origin.target.messageId}"] .cig_message_gen`);
    if (button.length) await cigMessageButton(button, { captureSelection: false, generate: productionGenerationEntrypoints.generateFromWand });
}

function viewGalleryImage(index, opener = document.activeElement) {
    const gallery = extension_settings[extensionName]?.gallery;
    if (!Array.isArray(gallery) || !gallery[index]) return;
    imageViewer.open({ items: gallery.map((item, i) => viewerArtifactItem({ source: galleryImageSource(item), record: item?.sourceMetadata?.generationRecord || null, scene: item?.sourceMetadata?.generationRecord?.scene || item?.prompt || '', artifactId: item?.id || `gallery:legacy:${i}`, destination: 'preview-gallery', chatId: item?.chatId || null, ownershipChatKey: item?.chatKey })), index, opener });
}

function configureCigViewerButton(messageElement) {
    const buttons = messageElement.find('.extraMesButtons');
    const navigation = imageNavigationContext(messageElement);
    if (!navigation) { buttons.find('.cig_view_image').remove(); return; }
    if (buttons.length && !buttons.find('.cig_view_image').length) {
        $('<button type="button" class="mes_button cig_view_image" title="View generated image" aria-label="View generated image"><i class="fa-solid fa-expand" aria-hidden="true"></i></button>').appendTo(buttons);
    }
}

function viewChatImage(messageElement, opener) {
    const navigation = imageNavigationContext(messageElement);
    if (!navigation) return false;
    const items = [];
    let index = -1;
    for (const [messageId, message] of (navigation.context.chat || []).entries()) {
        for (const [mediaIndex, media] of (Array.isArray(message?.extra?.media) ? message.extra.media : []).entries()) {
            if (!isCigOwnedMedia(media)) continue;
            if (messageId === navigation.messageId && mediaIndex === navigation.index) index = items.length;
            items.push(viewerArtifactItem({ source: media.url, record: media.cig_generation_record || null, displayPrompt: typeof media.title === 'string' ? media.title : '', scene: typeof media.cig_generation_record?.scene === 'string' ? media.cig_generation_record.scene : '', artifactId: media.cig_artifact_id || media.cig_generation_record?.artifactId || `chat:legacy:${messageId}:${mediaIndex}`, destination: 'message', target: { chatId: navigation.context.chatId, messageId, messageFingerprint: getMessageFingerprint(message) }, sender: message.is_user ? `{{user}} (${name1 || 'User'})` : `{{char}} (${message.name || navigation.context.name2 || 'Character'})`, chatId: navigation.context.chatId }));
        }
    }
    if (index < 0) return false;
    imageViewer.open({ items, index, opener });
    return true;
}

function onCigImageOpen(event) {
    const image = event.target instanceof Element ? event.target.closest('.mes_img') : null;
    if (!image || !image.closest('.mes_img_container, .mes_media_container')) return;
    const messageElement = $(image).closest('.mes');
    if (!imageNavigationContext(messageElement)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    viewChatImage(messageElement, messageElement.find('.cig_view_image')[0] || image);
}

async function confirmDestructiveAction(message, confirmLabel) {
    const popup = new Popup(message, POPUP_TYPE.CONFIRM, null, {
        okButton: confirmLabel,
        cancelButton: 'Cancel',
        animation: 'fast',
    });
    return (await popup.show()) === POPUP_RESULT.AFFIRMATIVE;
}

async function deleteGalleryImage(index) {
    if (guardPendingGalleryChanges()) return;
    const item = extension_settings[extensionName]?.gallery?.[index];
    if (!item || !await confirmDestructiveAction('Remove this image from Gallery? Saved files and historical references are preserved.', 'Remove image')) return;
    await mutateGalleryHistory('delete', item);
}

async function onCigMessageRendered(messageId) { injectMessageButton(messageId);renderGenerationRuns(); }

jQuery(async () => {
    debugLog.info('extension-started');
    removeRetiredMessageSurfaces();

    try {
        const response = await fetch(`/scripts/extensions/third-party/${extensionName}/settings.html`);
        if (!response.ok) throw new Error(`Failed to load template: ${response.status}`);
        const settingsHtml = await response.text();
        $('#extensions_settings').append(settingsHtml);
    } catch (error) {
        debugLog.error('settings-load-failed');
        toastr.error('Failed to load extension settings.', 'Context Image Generation');
        return;
    }

    renderProviderDropdown();
    chatLifecycleEpoch.advance();
    await loadSettings();

    $('#cig_settings [data-cig-tab]').on('click', function () {
        const selectedTab = activateSettingsTab($(this).attr('data-cig-tab'));
        if (selectedTab === 'images-cast') galleryRenderState.refresh();
        this.focus();
    }).on('keydown', function (event) {
        const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
        if (!keys.includes(event.key)) return;
        event.preventDefault();
        const tabs = $('#cig_settings [data-cig-tab]');
        const currentIndex = tabs.index(this);
        const nextIndex = event.key === 'Home' ? 0
            : event.key === 'End' ? tabs.length - 1
                : (currentIndex + (event.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
        const nextTab = tabs.eq(nextIndex);
        const selectedTab = activateSettingsTab(nextTab.attr('data-cig-tab'));
        if (selectedTab === 'images-cast') galleryRenderState.refresh();
        nextTab.trigger('focus');
    });

    $('#cig_settings > .inline-drawer > .inline-drawer-toggle').on('click', () => {
        setTimeout(async () => {
            const selectedTab = $('#cig_settings [data-cig-tab][aria-selected="true"]').attr('data-cig-tab');
            if (selectedTab === 'images-cast') galleryRenderState.refresh();
        }, 0);
    });

    $('#cig_model').on('change', () => saveSettingsDebounced());
    $('#cig_clear_retired_key').on('click', () => {
        const settings = extension_settings[extensionName];
        extension_settings[extensionName] = clearLegacyProviderKey(settings, settings.provider);
        saveSettingsDebounced(); toastr.info('The retired provider key was removed.', 'Context Image Generation');
    });
    $('#cig_convert_retired').on('click', () => {
        const settings = extension_settings[extensionName];
        const draft = convertLegacyProviderToCustom(settings.provider, createCustomConnectionId());
        if (!draft.valid) return;
        const store = getCustomConnectionStore(settings);
        settings.custom_connections = upsertCustomConnection(store, draft.connection);
        settings.custom_connection_editor_id = draft.connection.id;
        customConnectionDraftId = draft.connection.id;
        openConnectionEditor(draft.connection.id);
        saveSettingsDebounced();
    });
    $('#cig_provider').on('change', function () { useImageConnection($(this).val()); });
    $('#cig_setup_issue_diagnostics').on('click', exportDiagnostics);
    $('#cig_setup_fix').on('click', function () {
        const state = $(this).attr('data-readiness');
        if (state === 'needs-key') openConnectionEditor(extension_settings[extensionName].provider);
        else if (state === 'needs-provider') openConnectionEditor('');
        else { if (state === 'needs-method') $('#cig_advanced_setup').prop('open', true); $(state === 'needs-method' ? '#cig_model_method' : state === 'needs-model' ? '#cig_model' : '#cig_provider').trigger('focus'); }
    });
    $('#cig_edit_connection').on('click', () => openConnectionEditor(extension_settings[extensionName].provider));
    $('#cig_add_connection').on('click', () => openConnectionEditor(''));
    $('#cig_connection_editor_cancel').on('click', () => $('#cig_connection_editor').prop('hidden', true));
    $('#cig_connection_preset').on('change', function () { openConnectionEditor($(this).val()); });
    $('#cig_custom_connection_use').on('click', () => {
        const id = extension_settings[extensionName].custom_connection_editor_id;
        if (getCustomConnection(extension_settings[extensionName], id)) useImageConnection(id);
    });
    $('#cig_builtin_connection_use').on('click', () => useImageConnection(setupEditorProviderId));
    $('#cig_builtin_connection_save').on('click', () => {
        const settings = extension_settings[extensionName];
        if (!getProviderDefinition(setupEditorProviderId) || !projectProviderUi(setupEditorProviderId, settings.model).requiresApiKey) return;
        const key = String($('#cig_provider_api_key').val() || '').trim();
        if ($('#cig_builtin_connection_clear_key').prop('checked')) setProviderApiKey(settings, setupEditorProviderId, '');
        else if (key) setProviderApiKey(settings, setupEditorProviderId, key);
        renderProviderDropdown();
        $('#cig_provider').val(settings.provider);
        renderSetupReadiness(settings);
        renderCustomConnectionEditor();
        saveSettingsDebounced();
        void fetchManagedProviderModels({ automatic: true });
    });

    $('#cig_provider_api_key').on('input', () => $('#cig_connection_editing_status').text('Unsaved key. Save key to apply it.'));

    $(document).on('click', '.cig_recovery_save', function () {
        const id = $(this).attr('data-artifact-id');
        void saveRecovery.retry(id, () => persistPendingToGallery(id)).then(result => {
            if (result?.status !== 'busy') toastr.success('Image saved to Gallery.', 'Context Image Generation');
        }).catch(error => showGenerationError(error));
    });
    $(document).on('click', '.cig_recovery_download', function () { downloadPendingArtifact($(this).attr('data-artifact-id')); });
    $(document).on('click', '.cig_recovery_discard', function () {
        if (window.confirm('Discard this unsaved image? It cannot be recovered after leaving this session.')) pendingArtifacts.discard($(this).attr('data-artifact-id'));
    });
    renderPendingArtifacts();
    $('#cig_cancel_generation').on('click', function () {
        cancelCancellableRuns(generationCoordinator);
    });
    $('#cig_show_preflight').on('click', renderAdvancedPlanInspector);

    $('#cig_custom_connection_list').on('change', function () {
        const settings = extension_settings[extensionName];
        settings.custom_connection_editor_id = $(this).val() || '';
        customConnectionDraftId = settings.custom_connection_editor_id;
        setupEditorProviderId = settings.custom_connection_editor_id || 'custom';
        renderCustomConnectionEditor();
    });
    $('#cig_custom_connection_protocol, #cig_custom_connection_dual').on('change', renderCustomMethodFields);
    $('#cig_custom_connection_editor').on('input change', 'input, select', function () {
        $('#cig_custom_connection_use, #cig_custom_connection_test').prop('disabled', true);
        $('#cig_custom_connection_status').text('Unsaved changes. Save connection to apply them.');
    });
    $('#cig_custom_connection_save').on('click', function () {
        try {
            saveCustomConnectionFromEditor();
            toastr.success('Custom connection saved. No network request was made.', 'Context Image Generation');
        } catch (error) {
            toastr.warning(error.message, 'Context Image Generation');
        }
    });
    $('#cig_custom_connection_test').on('click', testCustomConnectionFromEditor);
    $('#cig_custom_connection_delete').on('click', deleteSelectedCustomConnection);

    modelSelectorController.bind({
        onRefresh: fetchManagedProviderModels,
    });
    $('#cig_model').on('focus', () => { void fetchManagedProviderModels({ automatic: true }); });
    $('#cig_aspect_ratio, #cig_image_size, #cig_thinking_level, #cig_use_google_search').on('change', () => { queueMicrotask(() => { rememberModelPreferences(extension_settings[extensionName]); saveSettingsDebounced(); }); });
    $('#cig_model_method').on('change', function () { try { saveSelectedModelMethod($(this).val()); } catch (error) { showGenerationError(error, 'Save model method'); } });
    $('#cig_show_all_models').on('change', function () { extension_settings[extensionName].show_all_models = this.checked; updateModelDropdown(); saveSettingsDebounced(); });
    $('#cig_model_search').off('input').on('input', updateModelDropdown);
    $('#cig_model_search_toggle').on('click', function () {
        const open = $(this).attr('aria-expanded') !== 'true';
        $(this).attr('aria-expanded', String(open)); $('#cig_model_search_panel').prop('hidden', !open);
        if (open) $('#cig_model_search').trigger('focus');
        else { $('#cig_model_search').val(''); updateModelDropdown(); }
    });
    $('#cig_add_model').on('click', () => { try { saveManagedModel(); } catch (error) { showGenerationError(error, 'Save model'); } });


    $('#cig_aspect_ratio').on('change', function () {
        extension_settings[extensionName].aspect_ratio = $(this).val();
        saveSettingsDebounced();
    });

    $('#cig_image_size').on('change', function () {
        extension_settings[extensionName].image_size = $(this).val();
        saveSettingsDebounced();
    });

    $('#cig_thinking_level').on('change', function () {
        extension_settings[extensionName].thinking_level = $(this).val();
        saveSettingsDebounced();
    });

    $('#cig_use_google_search').on('change', function () {
        extension_settings[extensionName].use_google_search = $(this).prop('checked');
        saveSettingsDebounced();
    });

    $('#cig_use_avatars').on('change', function () {
        writeGlobalAvatarPreference(extension_settings[extensionName], $(this).prop('checked'));
        saveSettingsDebounced();
    });

    $('#cig_include_descriptions').on('change', function () {
        extension_settings[extensionName].include_descriptions = $(this).prop('checked');
        saveSettingsDebounced();
    });

    $('#cig_use_previous_image').on('change', function () {
        extension_settings[extensionName].use_previous_image = $(this).prop('checked');
        extension_settings[extensionName].previous_image_opt_in_version = 1;
        saveSettingsDebounced();
    });

    $('#cig_retry_pending_scene_state').on('click', async () => { const result = await resumePendingSceneState({ reset: true }); toastr.info(result.scheduled ? 'Pending chat save retry scheduled.' : 'No safely identifiable pending saves in this chat. Older pending data is kept.', 'Context Image Generation'); });

    $('#cig_debug_logging').on('change', function () { extension_settings[extensionName].debug_logging = this.checked; saveSettingsDebounced(); });

    $('#cig_system_instruction').on('input', function () {
        extension_settings[extensionName].system_instruction = $(this).val();
        saveSettingsDebounced();
    });

    $('#cig_clear_gallery').on('click', clearGallery);
    $('#cig_gallery_restore').on('click', () => { void enqueueGalleryWrite(async () => {
        const pending = uncertainGalleryMutation; if (!pending) return;
        const settings = extension_settings[extensionName];
        const staged = stageGalleryRestoration({ settings, original: pending.original });
        const restored = await persistGalleryMutation({ settings, staged,
            saveSettings: async candidate => { Object.assign(settings, candidate); await saveSettings(); },
            readSettings: readGallerySettings,
        });
        if (restored.status === 'confirmed') { uncertainGalleryMutation = null; $('#cig_gallery_restore').prop('hidden', true); $('#cig_gallery_status').text('Previous Gallery history restored.'); }
        galleryRenderState.markDirty(); galleryRenderState.refresh();
    }); });

    $(document).on('click', '.cig_gallery_preview', function () {
        const index = Number(this.getAttribute('data-index'));
        viewGalleryImage(index, this);
    });

    $(document).on('click', '.cig_gallery_delete', async function (e) {
        e.stopPropagation();
        const index = Number(this.getAttribute('data-index'));
        await deleteGalleryImage(index);
    });

    $(document).on('click', '.cig_view_image', function (event) { event.preventDefault(); event.stopPropagation(); viewChatImage($(this).closest('.mes'), this); });
    $('#cig_preview_image').attr({ tabindex: '0', role: 'button', 'aria-label': 'View generated image' }).on('click keydown', function (event) {
        if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        const index = (extension_settings[extensionName]?.gallery || []).findIndex(item => item?.url === this.getAttribute('src'));
        if (index >= 0) viewGalleryImage(index, this);
        else if (previewArtifact?.source === this.getAttribute('src')) imageViewer.open({ items: [viewerArtifactItem(previewArtifact)], opener: this });
        else if (this.getAttribute('src')) imageViewer.open({ items: [{source: this.getAttribute('src'),prompt:''}], opener: this });
    });
    document.addEventListener('click', onCigImageOpen, true);
    document.addEventListener('swiped-left', onCigImageGesture, true);
    document.addEventListener('swiped-right', onCigImageGesture, true);
    document.addEventListener('click', onCigImageArrowClick, true);

    eventSource.on(event_types.CHAT_CHANGED, async () => {
        galleryClearConfirmation.close(); requestDetails.close(); correctionDialog.close(); imageViewer.close();
        sceneStateRetries.cancelAll();
        sceneRetryEntries.clear();
        chatLifecycleEpoch.advance();
        runPresentation.clear();renderGenerationRuns();
        setTimeout(async () => {
            injectAllMessageButtons();
            galleryRenderState.markDirty(); galleryRenderState.refresh();
            void resumePendingSceneState();
        }, 100);
    });

    eventSource.on(event_types.CHAT_CREATED, async () => {
        galleryClearConfirmation.close(); requestDetails.close(); correctionDialog.close(); imageViewer.close();
        sceneStateRetries.cancelAll();
        sceneRetryEntries.clear();
        chatLifecycleEpoch.advance();
        runPresentation.clear();renderGenerationRuns();
        setTimeout(async () => { injectAllMessageButtons(); galleryRenderState.markDirty(); galleryRenderState.refresh(); }, 100);
    });

    setTimeout(async () => {
        injectAllMessageButtons();
    }, 500);

    document.addEventListener('pointerdown', preserveWandSelection, true);
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') pendingWandSelection = null;
    }, true);

    registerProductionGenerationEntrypoints(productionGenerationEntrypoints, {
        registerWand: (generate) => $(document).on('click', '.cig_message_gen', function (event) {
            void cigMessageButton($(event.currentTarget), { generate });
        }),
        registerSlash: (generate) => SlashCommandParser.addCommandObject(SlashCommand.fromProps({
            name: 'proimagine',
            returns: 'URL of the generated image, or an empty string if generation failed',
            callback: (args, prompt) => slashCommandHandler(args, prompt, generate),
            aliases: ['proimg', 'geminiimg'],
            unnamedArgumentList: [
                SlashCommandArgument.fromProps({
                    description: 'Prompt for image generation',
                    typeList: [ARGUMENT_TYPE.STRING],
                    isRequired: true,
                }),
            ],
            helpString: 'Generate an image using Gemini Pro image generation. Example: /proimagine a beautiful sunset over mountains',
        })),
        registerCharacterMessageRendered: (handler) => eventSource.on(event_types.CHARACTER_MESSAGE_RENDERED, handler),
        registerUserMessageRendered: (handler) => eventSource.on(event_types.USER_MESSAGE_RENDERED, handler),
    });

    debugLog.info('extension-ready');
});
