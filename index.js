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
import { captureReferenceContributorSnapshot, createCapturedReferenceContributors, createReferenceContributorPipeline } from './lib/scene-generation/reference-contributors.js';
import { buildGenerationKey, getMessageFingerprint, validateMessageTarget } from './lib/rp-target.js';
import { attachNormalizedProviderError, getSafeProviderErrorLogFields, normalizeProviderError } from './lib/providers/errors.js';
import { createChatLifecycleEpoch } from './lib/rp-lifecycle.js';
import { createGenerationPlan, mapAspectRatioToImageSize } from './lib/generation-plan.js';
import { inspectGenerationPlan } from './lib/providers/preflight.js';
import { serializeDiagnosticsExport } from './lib/providers/diagnostics.js';
import { migrateProviderSettings } from './lib/providers/settings-migration.js';
import { appearanceLibraryEquivalent, extraStoryToolsEquivalent, loadExtensionSettings, persistExtensionSettings, providerSettingsEquivalent, removeRetiredGenerationDeadline, replaceWhenChanged } from './lib/settings-migration-change.js';
import { resolveCustomModelRoute, customModelRouteRevision, connectionRevision, createCustomConnectionId, customCredentialRef, isCurrentCustomDiscoveryCompletion, migrateCustomConnections, nextCustomDiscoveryEvidence, projectCurrentCustomDiscoveryState, removeCustomConnectionFromSettings, selectCustomConnection, upsertCustomConnection, validateCustomConnection } from './lib/providers/custom-connections.js';
import { activateImageConnection, rememberImageModel, projectSetupModels } from './lib/setup-connection-state.js';
import { deriveSetupReadiness, formatSetupRuntimeIssue, normalizeSettingsTab, projectImageSizePreference, projectReferencePreferences, projectSetupTabStatus, resolveInitialSettingsTab } from './lib/settings-ui.js';
import { createAccessibleDialogController } from './lib/gallery-dialog.js';
import { canIncrementallyPrependGalleryItem, createGalleryRenderState, reindexGalleryTileActionTargets } from './lib/gallery-render-state.js';
import { handleImageArrowNavigation, handleImageGesture, scheduleImageArrowConfiguration } from './lib/rp/image-navigation.js';
import { captureCanonForGeneration, isCanonReferenceOmission, notifyBrokenCanon, resolveHostAvatarIdentityReferences, selectSceneRelevantAvatarReferences } from './lib/rp/canon-generation-capture.js';
import { buildGenerationMessages, buildReferenceMessageParts, materializeHostAvatarReferenceAssets } from './lib/rp/reference-message-parts.js';
import { enforcePreviousImagePolicy, projectSelectedReferenceAssets } from './lib/rp/reference-policy.js';
import { POPUP_RESULT, POPUP_TYPE, Popup } from '../../../popup.js';
import {
    addAppearanceLook,
    buildAppearanceReferenceCandidates,
    galleryArtifactKey,
    listAppearanceIdentityChoices,
    materializeAppearanceAssets,
    migrateAppearanceLibrary,
    listVisibleAppearanceEntries,
    applyGalleryImageDeletion,
    getProtectedGalleryArtifactIds,
    trimGalleryToLimit,
    planGlobalLookDeletion,
    projectAppearanceLookActionState,
} from './lib/rp/appearance-library.js';
import { deleteAppearanceAssetFile, deleteAppearanceFile } from './lib/rp/appearance-assets.js';
import { CHAT_CANON_KEY, chatCanonRevisionFingerprint, clearChatIdentityPin, getChatAppearanceSource, getChatBinding, getChatCastOverrides, getChatIdentityPin, getChatWandPreferences, migrateChatCanon, selectLookForChat, setChatAppearanceSource, setChatBinding, setChatCastOverride, setChatIdentityPin, setChatLock, setChatWandPreferences } from './lib/rp/chat-canon.js';
import { enqueueLibraryMutation, persistChatCanonMetadata, persistVerifiedChatMutation, readPersistedExtensionLibrary, reconcilePendingOperation, verifyPersistedChatBinding, verifyPersistedChatMediaLink, verifyPersistedExtensionLibrary, verifyPersistedGalleryArtifact, verifyPersistedGalleryClear, verifyPersistedVisibleCanonPending } from './lib/rp/persistence-verifier.js';
import { persistOrphanCleanupRecovery, reconcileAppearanceOperations, runRebasedLibraryMutation } from './lib/rp/appearance-operations.js';
import { createAppearanceFeatureController, runRememberAppearance } from './lib/rp/appearance-runtime.js';
import { runGlobalLookDeletion, runStopUsingInChat } from './lib/rp/appearance-removal.js';
import { runClearGalleryPreservingLooks } from './lib/rp/appearance-migration.js';
import { buildVisibleCanonMediaArtifactId, linkVisibleCanonGalleryArtifact, linkVisibleCanonMediaArtifact } from './lib/rp/visible-canon.js';
import { createVisibleCanonPendingState, finalizeVisibleCanonPendingReplay, queueVisibleCanonPending, reconcileVisibleCanonPendingLink, resumeVisibleCanonPending, splitVisibleCanonPendingByChat } from './lib/rp/visible-canon-persistence.js';
import { buildAppearanceTruths, buildContinuityReferenceCandidates, projectContinuityShelf } from './lib/rp/continuity-shelf.js';
import { buildSceneGenerationSnapshot, createSceneArtifactMetadata, createSceneStatePending, persistAcceptedSceneState, SCENE_STATE_METADATA_KEY } from './lib/rp/scene-generation.js';
import { saveGroupChat } from '../../../group-chats.js';
import { renderCastCorrectionControls, CAST_CORRECTION_SETTINGS_CSS } from './lib/rp/cast-settings-ui.js';
import { projectReferenceReadiness, renderReferenceReadiness, REFERENCE_READINESS_CSS } from './lib/rp/reference-readiness.js';
import { compactReferenceReceipt, REFERENCE_RECEIPT_CSS } from './lib/rp/reference-receipt.js';
import { createOptionalFeatureLoader } from './lib/optional-feature-loader.js';
import { createOptionalFeatureLifecycle } from './lib/optional-feature-lifecycle.js';

const extensionName = 'context-image-generation';
const toastr = createTextNotifications(globalThis.toastr);
const debugLog = createDiagnosticLogger({ enabled: () => extension_settings[extensionName]?.debug_logging === true });
const extensionFolderPath = `scripts/extensions/third-party/${extensionName}`;
const STORY_MEMORY_SETTINGS_KEY = 'story_memory';
const CINEMATIC_AUTOMATION_KEY = 'cinematicAutomation';
const optionalFeatureLoader = createOptionalFeatureLoader({
    storyMemory: async () => {
        const [ui, runtime] = await Promise.all([
            import('./lib/rp/story-memory-ui.js'),
            import('./lib/rp/story-memory-runtime.js'),
        ]);
        return { ...ui, ...runtime };
    },
    cinematic: async () => {
        const [runtime, ui] = await Promise.all([
            import('./lib/rp/cinematic-runtime.js'),
            import('./lib/rp/cinematic-ui.js'),
        ]);
        return { ...runtime, ...ui };
    },
});
let storyMemoryFeature = null;
let cinematicFeature = null;

async function ensureStoryMemoryFeature() { storyMemoryFeature = await optionalFeatureLoader.load('storyMemory'); return storyMemoryFeature; }
async function ensureCinematicFeature() { cinematicFeature = await optionalFeatureLoader.load('cinematic'); return cinematicFeature; }
const optionalFeatureError = (error, operation) => showGenerationError(error, operation);
const storyMemoryLifecycle = createOptionalFeatureLifecycle({
    load: ensureStoryMemoryFeature,
    setup: (feature) => createStoryMemorySurface(feature),
    teardown: () => { storyMemorySurfaceMount?.destroy?.(); storyMemorySurfaceMount = null; storyMemoryController = null; pendingStoryMemoryContinuation = null; },
    onError: (error) => optionalFeatureError(error, 'Load Story Memory'),
});
const cinematicLifecycle = createOptionalFeatureLifecycle({
    load: ensureCinematicFeature,
    setup: (feature) => createCinematicSurface(feature),
    teardown: () => { cinematicRuntime?.destroy?.(); cinematicRuntime = null; cinematicUiController = null; $('.cig_cinematic_suggestion').remove(); },
    onError: (error) => optionalFeatureError(error, 'Load Cinematic'),
});
const DEFAULT_EXTRA_STORY_TOOLS = Object.freeze({ schema: 1, enabled: false, storyMemory: false, appearanceMemory: false, cinematic: false, iteration: false, gallery: false });

function normalizeExtraStoryTools(value) {
    const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    return {
        ...DEFAULT_EXTRA_STORY_TOOLS,
        enabled: source.enabled === true,
        storyMemory: source.storyMemory === true,
        appearanceMemory: source.appearanceMemory === true,
        cinematic: source.cinematic === true,
        iteration: source.iteration === true,
        gallery: source.gallery === true,
    };
}

function extraStoryTools() {
    const settings = extension_settings[extensionName] || {};
    return normalizeExtraStoryTools(settings.extra_story_tools);
}

function extraStoryToolEnabled(name) {
    const extras = extraStoryTools();
    return extras.enabled === true && extras[name] === true;
}

const defaultSettings = {
    debug_logging: false,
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
    extra_story_tools: { schema: 1, enabled: false, storyMemory: false, appearanceMemory: false, cinematic: false, iteration: false, gallery: false },
    cinematic_automation_sessions: { schema: 1, chats: {} },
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
    [STORY_MEMORY_SETTINGS_KEY]: { schema: 2, artifacts: {}, collections: {} },
    visible_canon_pending: {},
    rp_library: { schema: 1, identities: {}, assets: {}, preferences: {} },
    scene_state_pending: { schema: 1, pending: {} },
    cinematic_automation: { schema: 1, enabled: false, mode: 'balanced', budgetType: 'generations', generationLimit: 5, costCeiling: null },
};

const MAX_GALLERY_SIZE = 50;
const generationCoordinator = createRunCoordinator({ resourceKey: plan => plan?.persistenceKey || (plan?.target?.chatId ? `chat:${plan.target.chatId}` : null) });
let lastGenerationPlanInspection = null;
let setupRuntimeIssue = null;
let hostCompatibilityRequest = null;
const hostCompatibilityCache = new Map();
let storyMemoryController = null;
let storyMemorySurfaceMount = null;
let storyMemoryLoadPromise = null;
let storyMemoryLoadCapture = null;
let pendingStoryMemoryContinuation = null;
let cinematicRuntime = null;
let cinematicUiController = null;
let imagesCastSettingsStale = true;
let pendingRecoveryScheduled = false;
function galleryIsVisible() {
    return (extraStoryToolEnabled('gallery') || hasRecoveryImages()) && imagesCastSettingsAreVisible();
}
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
const pendingArtifacts = createPendingArtifactStore();
const galleryImageDisposers = new WeakMap();
const galleryImageViews = createHostImageViews({ read: (item, { signal }) => readHostImage(galleryImageSource(item), { kind: 'gallery', signal }) });
const enqueueGalleryWrite = createPersistenceFence();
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
pendingArtifacts.subscribe(() => renderPendingArtifacts());
window.addEventListener('beforeunload', event => {
    if (pendingArtifacts.hasRetained()) { event.preventDefault(); event.returnValue = ''; }
});
window.addEventListener('pagehide', event => { if (!event.persisted) { pendingArtifacts.clear(); galleryImageViews.dispose(); } });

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
        galleryId: id, mimeType: artifact.mimeType, chatId: metadata.chat?.chatId || null,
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
    const blob = new Blob([serializeDiagnosticsExport({ runs: generationCoordinator.list(), discovery: settings.model_discovery })], { type: 'application/json' });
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
    modelDiscoveryUiSequence += 1;
    return cancelModelRefreshUi($, {
        providerId,
        cancelDiscovery: (id) => modelDiscoveryCoordinator.cancel(id),
    });
}

// --- LinkAPI ChatGPT (gpt-image) helpers (pure, text-prompt only) ---

function isOpenAiImageModel(model) {
    return /^(gpt-image|dall-e)/i.test(model || '');
}

const mapAspectRatioToSize = mapAspectRatioToImageSize;

function extractPromptText(messages) {
    const parts = [];
    for (const msg of messages || []) {
        if (Array.isArray(msg.content)) {
            for (const part of msg.content) {
                if (part && part.type === 'text' && part.text) {
                    parts.push(part.text);
                }
            }
        } else if (typeof msg.content === 'string' && msg.content) {
            parts.push(msg.content);
        }
    }
    return parts.join('\n\n');
}

function parseImagesResponse(json) {
    const item = json && Array.isArray(json.data) ? json.data[0] : null;
    return { b64: (item && item.b64_json) || null, url: (item && item.url) || null };
}

/*
async function requestOpenAiImages({ apiKey, model, prompt, size, baseUrl, providerId = 'unknown', signal }) {
    const response = await fetch(`${baseUrl}/images/generations`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey || ''}`,
        },
        body: JSON.stringify(buildOpenAiImagesRequest({
            model,
            prompt,
            size,
            responseFormat: 'b64_json',
        })),
        signal,
    });

    if (!response.ok) {
        const errorText = await response.text();
        let message = `API Error: ${response.status}`;
        try {
            const json = JSON.parse(errorText);
            message = json.error?.message || json.message || message;
        } catch (e) { }
        const providerError = attachNormalizedProviderError(new Error(message), {
            providerId,
            modelId: model,
            status: response.status,
            responseText: errorText,
        });
        debugLog.error('openai-failed', getSafeProviderErrorLogFields(providerError));
        throw providerError;
    }

    const { b64, url: imageUrl } = parseOpenAiImagesResponse(await response.json());
    if (b64) {
        return { imageData: b64, mimeType: 'image/png' };
    }

    return await downloadImageData(imageUrl, { signal });
}
*/
async function fetchManagedProviderModels() {
    const settings = extension_settings[extensionName];
    const providerId = settings.provider || 'makersuite';
    const discoveryState = getProviderDiscoveryState(settings, providerId);
    const ui = projectSelectedProviderUi(settings, providerId, settings.model, {
        localEntries: getProviderModelEntries(settings, providerId),
        discoveryEvidence: discoveryState.evidence,
        discoveryWarning: discoveryState.warning,
    });
    if (!ui?.modelDiscovery?.refreshEnabled) {
        if (ui?.modelDiscovery?.disabledReason) toastr.info(ui.modelDiscovery.disabledReason, 'Context Image Generation');
        return;
    }

    const key = getProviderApiKey(settings, providerId);
    const customConnection = getCustomConnection(settings, providerId);
    const catalogRequiresKey = customConnection ? (customConnection.catalogAuth ? customConnection.catalogAuth !== 'none' : Boolean(customConnection.credentialRef)) : ui.requiresApiKey;
    if (catalogRequiresKey && !key) {
        toastr.warning(`Enter a ${ui.label} key first.`, 'Context Image Generation');
        return;
    }

    const capturedCustomRevision = customConnection ? connectionRevision(customConnection) : '';
    const refreshToken = ++modelDiscoveryUiSequence;
    const fetchButtons = $('#cig_model_refresh');
    setBusyState(fetchButtons, true, { busyTitle: 'Refreshing models…' });
    try {
        const result = customConnection
            ? await modelDiscoveryCoordinator.refreshCustom(providerId, {
                connection: customConnection,
                authPreset: customConnection.catalogAuth || (customConnection.credentialRef ? (customConnection.protocol === 'gemini-compatible' ? 'gemini-api-key' : 'bearer') : 'none'),
                credential: key,
                existingEvidence: getCustomConnectionStore(settings).evidence[providerId],
                savedModels: getProviderModelEntries(settings, providerId),
                fetchImpl: fetch,
            })
            : await modelDiscoveryCoordinator.refresh(providerId, { apiKey: key });
        const currentSettings = extension_settings[extensionName];
        const currentProviderId = currentSettings.provider || 'makersuite';
        if (result?.stale || refreshToken !== modelDiscoveryUiSequence || currentProviderId !== providerId) return;
        if (customConnection && !isCurrentCustomDiscoveryCompletion({
            providerId,
            capturedRevision: capturedCustomRevision,
            result,
            currentProviderId,
            currentConnection: getCustomConnection(currentSettings, providerId),
        })) return;
        setProviderModelRecords(currentSettings, providerId, customConnection
            ? mergeCustomDiscoveryModelRecords(getProviderModelEntries(currentSettings, providerId), result, customConnection)
            : mergeDiscoveryModelRecords(getProviderModelEntries(currentSettings, providerId), result, providerId));
        setProviderDiscoveryState(currentSettings, providerId, result);
        updateModelDropdown();
        renderModelManager();
        saveSettingsDebounced();
        if (result.warning) {
            setSetupRuntimeIssue(result.warning, 'Provider model discovery');
            toastr.warning(`${result.warning.userMessage} Your current model list was kept.`, 'Context Image Generation');
        }
        else {
            const outcome = getDiscoveryRefreshMessage(result);
            toastr[outcome.level](outcome.message, 'Context Image Generation');
        }
    } catch (error) {
        if (error?.code === 'MODEL_CATALOG_CAPACITY') { showGenerationError(error); return; }
        setSetupRuntimeIssue(error, 'Provider model discovery');
        const safeError = normalizeProviderError(error, { providerId, modelId: settings.model });
        toastr.error(`${safeError.userMessage} Your current model list was kept.`, 'Context Image Generation');
    } finally {
        if (refreshToken === modelDiscoveryUiSequence) {
            setBusyState(fetchButtons, false);
            updateModelDropdown();
            renderModelManager();
        }
    }
}
// Dev aid: reach the pure helpers from the DevTools console for verification.
window.cigDebug = Object.assign(window.cigDebug || {}, {
    isOpenAiImageModel,
    mapAspectRatioToSize,
    extractPromptText,
    parseImagesResponse,
    buildAppearanceReferenceCandidates,
});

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
    settings.custom_connection_editor_id = validation.connection.id;
    setupEditorProviderId = validation.connection.id;
    customConnectionDraftId = validation.connection.id;
    renderProviderDropdown();
    $('#cig_provider').val(settings.provider);
    renderCustomConnectionEditor();
    refreshManagedModels();
    saveSettingsDebounced();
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
        if (testToken !== modelDiscoveryUiSequence || !isCurrentCustomDiscoveryCompletion({
            providerId: connection.id,
            capturedRevision,
            result,
            currentConnection: getCustomConnection(currentSettings, connection.id),
        })) return;
        const mergedModels = mergeCustomDiscoveryModelRecords(
            getProviderModelEntries(currentSettings, connection.id), result, connection,
        );
        setProviderModelRecords(currentSettings, connection.id, mergedModels);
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

function renderProviderDropdown() {
    const settings = extension_settings[extensionName] || {};
    const $providerSelect = $('#cig_provider').empty();
    const customConnections = Object.values(getCustomConnectionStore(settings).connections);
    const inactiveSelection = customConnections.find(connection => connection.id === settings.provider && connection.enabled === false);
    if (inactiveSelection) $providerSelect.append($('<option>').val(inactiveSelection.id).text(`${inactiveSelection.label} (disabled)`).prop('disabled', true));
    for (const provider of projectProviderOptions({ customConnections })) {
        if (provider.available === false && provider.id !== settings.provider) continue;
        const definition = getProviderDefinition(provider.id);
        if (definition?.credentialKey && !getProviderApiKey(settings, provider.id) && provider.id !== settings.provider) continue;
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
    renderChatAppearanceSources();
    $('#cig_connection_editor').prop('hidden', true);
    saveSettingsDebounced();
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
        label: `${model.label || model.id}${model.label && model.label !== model.id ? ` — ${model.id}` : ''}`,
        knownImage: model.source?.kind === 'built-in' || (!model.source && Boolean(model.transport)) || model.capabilities?.imageGeneration?.state === 'supported' || model.routeEvidence?.state === 'verified',
    }));
    if (settings.model && !all.some(model => model.id === settings.model)) all.push({ id: settings.model, label: `${settings.model} — not in the latest list` });
    const models = projectSetupModels(all, { selectedModelId: settings.model, query: $('#cig_model_search').val(), showAll: $('#cig_show_all_models').prop('checked') });
    return { providerId, models, selectedModelId: settings.model || '', ui };
}

const modelSelectorController = createModelSelectorController($, {
    getSettings: () => extension_settings[extensionName],
    getModelContext: getSetupModelContext,
    getSelectedRoute: getSelectedModelRoute,
    cancelDiscovery: cancelModelDiscovery,
    clearRuntimeIssue: clearSetupRuntimeIssue,
    renderCapabilityUi: toggleImageSizeVisibility,
    renderReadinessUi: renderSetupReadiness,
    renderModelManagerUi: renderModelManager,
    renderAppearanceUi: renderChatAppearanceSources,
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

async function createStoryMemorySurface(featureOverride = null) {
    if (!extraStoryToolEnabled('storyMemory')) return;
    const feature = featureOverride || await ensureStoryMemoryFeature();
    const settings = extension_settings[extensionName];
    const runtime = feature.createStoryMemoryRuntime({
        extensionName,
        settings,
        getChat: () => getContext().chat || [],
        getChatId: () => getContext().chatId,
        isCurrent: ({ chatId, epoch }) => String(getContext().chatId) === String(chatId) && chatLifecycleEpoch.isCurrent(epoch),
        saveSettings,
        fetchImpl: fetch,
        getHeaders: getRequestHeaders,
    });
    const dependencies = {
        ...runtime,
        getContinuePreviewContext: ({ artifact } = {}) => {
            const currentSettings = extension_settings[extensionName] || {};
            const capability = getSelectedReferenceCapability(currentSettings);
            return {
                previousImageEnabled: currentSettings.use_previous_image === true,
                identityLabel: artifact?.sourceMoment?.sender || artifact?.sourceMoment?.name || 'Current chat',
                readiness: capability?.maxCount > 0
                    ? 'Ready: the current model accepts a prior image.'
                    : 'Not ready: the current model cannot accept a prior image.',
            };
        },
        enablePreviousImage: ({ chatId, epoch } = {}) => {
            if (String(getContext().chatId) !== String(chatId) || !chatLifecycleEpoch.isCurrent(epoch)) throw new Error('Previous image setting was not changed because the chat changed.');
            const currentSettings = extension_settings[extensionName] || {};
            currentSettings.use_previous_image = true;
            currentSettings.previous_image_opt_in_version = 1;
            $('#cig_use_previous_image').prop('checked', true);
            saveSettingsDebounced();
            return { status: 'enabled', previousImageEnabled: true };
        },
        clearContinue: ({ chatId, epoch, stageToken } = {}) => {
            if (String(getContext().chatId) !== String(chatId) || !chatLifecycleEpoch.isCurrent(epoch)) throw new Error('The staged scene was not cleared because the chat changed.');
            if (!pendingStoryMemoryContinuation || !stageToken || pendingStoryMemoryContinuation.stageToken !== stageToken) return { status: 'stale', stale: true };
            pendingStoryMemoryContinuation = null;
            return { status: 'cleared' };
        },
        canContinueFromScene: () => {
            const currentSettings = extension_settings[extensionName] || {};
            const capability = getSelectedReferenceCapability(currentSettings);
            return capability?.maxCount > 0
                ? { allowed: true }
                : { allowed: false, reason: 'The current model cannot accept a prior scene image. Choose a model with image-reference support before continuing.' };
        },
        continuePlanner: async (request) => {
            const captured = { chatId: request.chatId, epoch: request.epoch };
            if (!String(getContext().chatId) || String(getContext().chatId) !== String(captured.chatId) || !chatLifecycleEpoch.isCurrent(captured.epoch)) {
                throw new Error('Continue from this scene was blocked because the chat changed.');
            }
            pendingStoryMemoryContinuation = {
                plan: cloneSnapshot(request.plan),
                selectedImage: cloneSnapshot(request.plan?.selectedImage),
                artifactId: request.artifactId,
                artifactVersion: request.artifactVersion,
                requestId: request.requestId,
                stageToken: request.stageToken,
                chatId: captured.chatId,
                epoch: captured.epoch,
            };
            return {
                status: 'planned',
                artifactId: request.artifactId,
                artifactVersion: request.artifactVersion,
                requestId: request.requestId,
                chatId: captured.chatId,
            };
        },
    };
    storyMemoryController = feature.createStoryMemoryController(dependencies);
    storyMemoryLoadPromise = null;
    storyMemoryLoadCapture = null;
    const host = document.getElementById('cig_story_memory_surface');
    if (!host) return;
    storyMemorySurfaceMount?.destroy?.();
    storyMemorySurfaceMount = feature.mountStoryMemorySurface(host, storyMemoryController, { installStyles: true, autoLoad: false });
    void loadStoryMemoryForCurrentChat();
}

function loadStoryMemoryForCurrentChat(captured = null) {
    if (!storyMemoryController) return Promise.resolve({ status: 'unavailable', error: 'Story Memory is not mounted.' });
    const target = captured || { chatId: getContext().chatId, epoch: chatLifecycleEpoch.capture() };
    const token = { chatId: target.chatId, epoch: target.epoch };
    const promise = Promise.resolve(storyMemoryController.load({ chatId: token.chatId }));
    storyMemoryLoadCapture = token;
    storyMemoryLoadPromise = promise;
    return promise;
}

function refreshStoryMemorySurface() {
    if (!extraStoryToolEnabled('storyMemory') || !storyMemoryController) return;
    pendingStoryMemoryContinuation = null;
    void loadStoryMemoryForCurrentChat();
}

function cinematicRuntimeSettings() {
    const settings = extension_settings[extensionName] || {};
    const configured = settings.cinematic_automation || {};
    return {
        ...configured,
        enabled: configured.enabled === true,
        mode: configured.enabled === true ? configured.mode : 'off',
        generationLimit: configured.budgetType === 'cost' ? null : configured.generationLimit,
        costCeiling: configured.budgetType === 'cost' ? configured.costCeiling : null,
    };
}

function renderCinematicSuggestion(suggestion = cinematicRuntime?.getState()?.suggestion) {
    $('.cig_cinematic_suggestion').remove();
    if (!suggestion?.suggestionId || suggestion.target?.messageId === null || suggestion.target?.messageId === undefined) return;
    if (suggestion.target?.chatId !== undefined && suggestion.target?.epoch !== undefined
        && !chatCaptureIsCurrent({ chatId: suggestion.target.chatId, epoch: suggestion.target.epoch })) return;
    const messageElement = $(`.mes[mesid="${Number(suggestion.target.messageId)}"]`);
    if (!messageElement.length) return;
    if (!cinematicFeature) return;
    const root = $(cinematicFeature.renderCinematicSuggestionCard(suggestion));
    const anchor = messageElement.find('.mes_img_container, .mes_media_container, .mes_text').last();
    if (anchor.length) anchor.after(root); else messageElement.append(root);
}

async function createCinematicSurface(featureOverride = null) {
    if (!extraStoryToolEnabled('cinematic')) return;
    const feature = featureOverride || await ensureCinematicFeature();
    const settings = extension_settings[extensionName];
    const runtimeSettings = cinematicRuntimeSettings();
    cinematicRuntime = feature.createCinematicRuntime({
        settings: runtimeSettings,
        getChatId: () => getContext().chatId,
        getEpoch: () => chatLifecycleEpoch.capture(),
        readState: () => ({
            cinematicAutomation: chat_metadata?.[CHAT_CANON_KEY]?.[CINEMATIC_AUTOMATION_KEY],
            storyState: chat_metadata?.[SCENE_STATE_METADATA_KEY],
        }),
        writeState: (value, { chatId } = {}) => {
            if (chatId && String(chatId) !== String(getContext().chatId)) return;
            if (!chat_metadata[CHAT_CANON_KEY] || typeof chat_metadata[CHAT_CANON_KEY] !== 'object') chat_metadata[CHAT_CANON_KEY] = {};
            chat_metadata[CHAT_CANON_KEY][CINEMATIC_AUTOMATION_KEY] = feature.compactCinematicRuntimeState(value.cinematicAutomation);
            chat_metadata[SCENE_STATE_METADATA_KEY] = value.storyState;
        },
        saveChat: () => saveChatConditional(),
        readDurableState: ({ chatId } = {}) => settings.cinematic_automation_sessions?.chats?.[String(chatId)] || null,
        writeDurableState: (value, { chatId } = {}) => {
            if (!chatId) return;
            const store = settings.cinematic_automation_sessions;
            if (!store || typeof store !== 'object' || Array.isArray(store)) return;
            store.chats = store.chats && typeof store.chats === 'object' && !Array.isArray(store.chats) ? store.chats : {};
            store.chats[String(chatId)] = value;
            const keys = Object.keys(store.chats);
            for (const staleKey of keys.slice(0, Math.max(0, keys.length - 24))) delete store.chats[staleKey];
        },
        saveDurableState: async () => { await saveSettings(); },
        fingerprint: getMessageFingerprint,
        routeKey: () => {
            const currentSettings = extension_settings[extensionName] || {};
            return { provider: currentSettings.provider || '', model: currentSettings.model || '', connection: currentSettings.custom_connection_editor_id || '' };
        },
        interpret: ({ message, messageId, priorStoryState }) => {
            const context = getContext();
            const recentContext = (context.chat || []).slice(Math.max(0, Number(messageId) - 11), Number(messageId));
            return buildSceneGenerationSnapshot({
                clickedMessage: message,
                recentContext,
                identities: getAppearanceIdentityChoices(),
                priorStoryState,
                settings,
            });
        },
    });
    cinematicRuntime.load({ chatId: getContext().chatId, epoch: chatLifecycleEpoch.capture() });
    cinematicUiController = feature.createCinematicUiController({
        getSuggestion: () => cinematicRuntime?.getState()?.suggestion,
        stage: (id) => {
            const captured = { chatId: getContext().chatId, epoch: chatLifecycleEpoch.capture() };
            return cinematicRuntime.stage(id).then((result) => {
                if (result?.status === 'staged' && chatCaptureIsCurrent(captured)) {
                    const suggestion = result.suggestion || {};
                    const shot = suggestion.adjustments?.prompt || suggestion.proposedShot || '';
                    chat_metadata[CHAT_CANON_KEY] = setChatWandPreferences(chat_metadata?.[CHAT_CANON_KEY], {
                        stagedSuggestion: { suggestionId: id, shot, kind: suggestion.kind || '' },
                    });
                    void saveChatConditional();
                    renderCinematicSuggestion(null);
                } else if (chatCaptureIsCurrent(captured)) renderCinematicSuggestion();
                return result;
            });
        },
        adjust: (id, adjustments) => {
            const captured = { chatId: getContext().chatId, epoch: chatLifecycleEpoch.capture() };
            return cinematicRuntime.adjust(id, adjustments).then((result) => { if (chatCaptureIsCurrent(captured)) renderCinematicSuggestion(); return result; });
        },
        dismiss: (id) => {
            const captured = { chatId: getContext().chatId, epoch: chatLifecycleEpoch.capture() };
            return cinematicRuntime.dismiss(id).then((result) => {
                if (chatCaptureIsCurrent(captured)) {
                    if (result?.status === 'dismissed') renderCinematicSuggestion(null);
                    else renderCinematicSuggestion();
                }
                return result;
            });
        },
    });
    feature.installCinematicStyles(document);
    renderCinematicSuggestion();
}

async function observeCinematicMessage(messageId) {
    if (!extraStoryToolEnabled('cinematic')) return;
    const context = getContext();
    const message = context.chat?.[Number(messageId)];
    if (!message || !message.mes || message.is_system || !cinematicRuntime) return;
    const result = await cinematicRuntime.observe({
        chatId: context.chatId,
        epoch: chatLifecycleEpoch.capture(),
        messageId: Number(messageId),
        message,
    });
    if (result.status !== 'stale') renderCinematicSuggestion();
}

function hasPendingRecoveryWork() {
    const settings = extension_settings[extensionName] || {};
    const hasEntries = (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length);
    return hasEntries(settings.rp_library?.operations)
        || hasEntries(settings.visible_canon_pending)
        || hasEntries(chat_metadata?.[CHAT_CANON_KEY]?.visibleCanonPending)
        || hasEntries(settings.scene_state_pending?.pending);
}

function schedulePendingRecovery() {
    if (!hasPendingRecoveryWork()) return false;
    if (pendingRecoveryScheduled) return false;
    pendingRecoveryScheduled = true;
    const run = async () => {
        pendingRecoveryScheduled = false;
        try {
            await enqueueLibraryMutation(() => resumePendingAppearanceOperations());
            await resumePendingVisibleCanonLinks();
            await resumePendingSceneState();
        } catch (error) {
            debugLog.warn('recovery-deferred');
        }
    };
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(() => { void run(); }, { timeout: 2000 });
    } else {
        setTimeout(() => { void run(); }, 750);
    }
    return true;
}

function imagesCastSettingsAreVisible() {
    return $('#cig_settings .inline-drawer-content').is(':visible')
        && !$('#cig_settings_panel_images_cast').prop('hidden');
}

function renderImagesCastSettings({ force = false } = {}) {
    if (!force && (!imagesCastSettingsStale || !imagesCastSettingsAreVisible())) return false;
    galleryRenderState.refresh({ force });
    renderAppearanceList();
    renderChatAppearanceSources();
    imagesCastSettingsStale = false;
    return true;
}

function markImagesCastSettingsStale() {
    imagesCastSettingsStale = true;
    galleryRenderState.markDirty();
    renderImagesCastSettings();
}

async function loadSettings() {
    const persistedSettings = extension_settings[extensionName];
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
    if (removeRetiredGenerationDeadline(cigSettings)) settingsMigrated = true;
    if (!hadExplicitPreviousImageOptIn) {
        // Privacy-first migration: old versions could leave this enabled as
        // test/profile state. Require one deliberate opt-in on the new UI.
        cigSettings.use_previous_image = false;
        cigSettings.previous_image_opt_in_version = 1;
        settingsMigrated = true;
    }
    const extraStoryToolsChange = replaceWhenChanged(cigSettings.extra_story_tools, normalizeExtraStoryTools, extraStoryToolsEquivalent);
    if (extraStoryToolsChange.changed) {
        cigSettings.extra_story_tools = extraStoryToolsChange.value;
        settingsMigrated = true;
    }
    if (!cigSettings.cinematic_automation || typeof cigSettings.cinematic_automation !== 'object' || Array.isArray(cigSettings.cinematic_automation)) {
        cigSettings.cinematic_automation = { ...defaultSettings.cinematic_automation };
        settingsMigrated = true;
    } else {
        const cinematic = cigSettings.cinematic_automation;
        if (!['conservative', 'balanced', 'frequent', 'off'].includes(cinematic.mode)) { cinematic.mode = 'balanced'; settingsMigrated = true; }
        if (!['generations', 'cost'].includes(cinematic.budgetType)) { cinematic.budgetType = 'generations'; settingsMigrated = true; }
        cinematic.enabled = cinematic.enabled === true;
        const limit = Number.parseInt(cinematic.generationLimit, 10);
        if (!Number.isInteger(limit) || limit < 1) { cinematic.generationLimit = 5; settingsMigrated = true; } else cinematic.generationLimit = Math.min(limit, 100);
        const ceiling = Number(cinematic.costCeiling);
        if (cinematic.costCeiling !== null && (!Number.isFinite(ceiling) || ceiling < 0)) { cinematic.costCeiling = null; settingsMigrated = true; }
    }
    if (!cigSettings.cinematic_automation_sessions || typeof cigSettings.cinematic_automation_sessions !== 'object' || Array.isArray(cigSettings.cinematic_automation_sessions)) {
        cigSettings.cinematic_automation_sessions = { ...defaultSettings.cinematic_automation_sessions, chats: {} };
        settingsMigrated = true;
    } else if (!cigSettings.cinematic_automation_sessions.chats || typeof cigSettings.cinematic_automation_sessions.chats !== 'object' || Array.isArray(cigSettings.cinematic_automation_sessions.chats)) {
        cigSettings.cinematic_automation_sessions.chats = {};
        settingsMigrated = true;
    }
    const appearanceLibraryChange = replaceWhenChanged(cigSettings.rp_library, migrateAppearanceLibrary, appearanceLibraryEquivalent);
    if (appearanceLibraryChange.changed) {
        cigSettings.rp_library = appearanceLibraryChange.value;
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
    if (cigSettings.use_char_avatar !== undefined || cigSettings.use_user_avatar !== undefined) {
        cigSettings.use_avatars = Boolean(cigSettings.use_char_avatar || cigSettings.use_user_avatar);
        delete cigSettings.use_char_avatar;
        delete cigSettings.use_user_avatar;
        settingsMigrated = true;
    }

    if (settingsMigrated) {
        void persistExtensionSettings(cigSettings, saveSettingsDebounced);
    }

    schedulePendingRecovery();


    $('#cig_provider').val(extension_settings[extensionName].provider);
    updateModelDropdown();
    $('#cig_model').val(extension_settings[extensionName].model);
    $('#cig_provider_api_key').val('');
    $('#cig_aspect_ratio').val(extension_settings[extensionName].aspect_ratio);
    $('#cig_image_size').val(extension_settings[extensionName].image_size);
    $('#cig_thinking_level').val(extension_settings[extensionName].thinking_level);
    $('#cig_use_google_search').prop('checked', extension_settings[extensionName].use_google_search);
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
    renderExtraStoryTools();
    markImagesCastSettingsStale();
    if (extraStoryToolEnabled('storyMemory')) await storyMemoryLifecycle.enable();
    if (extraStoryToolEnabled('cinematic')) await cinematicLifecycle.enable();
    renderCustomConnectionEditor();
    selectInitialSettingsTab(cigSettings);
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
        : Object.keys(getProviderDefinition(providerId)?.transports || {});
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
    clearSetupRuntimeIssue();
    refreshManagedModels();
    saveSettingsDebounced();
}

function saveSelectedModelMethod(method) {
    const settings = extension_settings[extensionName];
    const providerId = settings.provider;
    if (!settings.model || !method || getModelDefinition(providerId, settings.model)) return;
    const custom = getCustomConnection(settings, providerId);
    const methods = custom ? Object.keys(custom.generationMethods || { [custom.protocol]: {} }) : Object.keys(getProviderDefinition(providerId)?.transports || {});
    if (!methods.includes(method)) return;
    const transportId = custom ? (method === 'gemini-compatible' ? 'sillytavern-gemini-proxy' : 'openai-images') : method;
    const protocol = (resolveAdapterId(transportId) || transportId) === 'openai-images' ? 'openai-images' : 'gemini-compatible';
    const entries = getProviderModelEntries(settings, providerId);
    const previous = entries.find(model => model.id === settings.model) || { id: settings.model, providerId };
    const replacement = { ...previous, source: { kind: 'manual' }, transportId, capabilities: {}, routeEvidence: { state: 'configured', source: 'user-configured-protocol', observedAt: new Date().toISOString(), protocol, requestShapeRevision: protocol === 'openai-images' ? 'openai-images-v1' : 'st-gemini-proxy-v1' } };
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
            const charName = context.name2 || 'Character';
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
    const identities = getAppearanceIdentityChoices({ includeSavedAppearance: false, hostContext });
    return {
        identities,
        truths: continuityTruths(identities, { hostContext, allowAppearanceState: false }),
        activeCharacterAvatar: hostContext.activeCharacterAvatar,
        personaAvatar: hostContext.personaAvatar,
        groupCharacterAvatars: hostContext.groupCharacterAvatars,
        assetSources: hostContext.assetSources,
    };
}

function captureSavedAppearanceContributorState(settings, hostContext, gallerySnapshot) {
    const library = cloneSnapshot(settings?.rp_library);
    const chatState = cloneSnapshot(chat_metadata?.[CHAT_CANON_KEY]);
    const identities = getAppearanceIdentityChoices({
        includeSavedAppearance: true,
        hostContext,
        libraryValue: library,
        chatStateValue: chatState,
    });
    return {
        identities,
        truths: continuityTruths(identities, { hostContext, chatState, allowAppearanceState: true }),
        sourcePreferences: cloneSnapshot(appearanceSourcePreferences(chatState)),
        savedInput: { library, gallery: cloneSnapshot(gallerySnapshot), chatState, identities: cloneSnapshot(identities) },
    };
}

async function confirmCustomConnectionRoute(settings, invocation) {
    const connection = getCustomConnection(settings, settings.provider);
    if (!connection) return { accepted: true, confirmedRevision: '' };
    const model = getProviderModelEntries(settings, connection.id).find(entry => entry.id === settings.model);
    const route = resolveCustomModelRoute(connection, model);
    if (!route) throw new Error('Choose a generation method for this model in Setup.');
    if (model?.capabilities?.imageGeneration?.state === 'supported') return { accepted: true, confirmedRevision: route.revision };
    if (!['wand', 'slash'].includes(invocation)) throw new Error(`Unsupported generation source: ${invocation || 'missing'}`);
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
    const scenePrompt = buildScenePrompt({
        sourceMessage: prompt, focusText, sender: sender || '',
        nearbyMessages: cloneSnapshot(getRecentMessages(1, messageId)) || [],
        useStoryContext: messageId !== null || sender !== null,
    });
    const recentMessages = scenePrompt.nearbyMessages;
    let messageContent = scenePrompt.messageContent;
    let descriptionText = '';
    if (settings.include_descriptions) {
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
    // Optional image sources are collected after this capture through the
    // contributor pipeline. Saved appearance library and binding data are
    // excluded from the core/settings/plan snapshot and remain isolated in
    // opaque contributor-owned input.
    const capability = resolveRouteReferenceCapability({ model: routeModel, transportId: legacyTransport, protocol: customRoute?.protocol });
    const activeCredential = getProviderApiKey(settings, providerId);
    const settingsSnapshot = createGenerationSettingsSnapshot(settings);
    const chatPreferences = getChatWandPreferences(chat_metadata?.[CHAT_CANON_KEY]) || {};
    const effectiveCastOverrides = invocation === 'wand' ? chatCastPreferences() : [];
    const currentChatId = String(getContext().chatId || '');
    const gallerySnapshot = Array.isArray(settingsSnapshot.gallery)
        ? settingsSnapshot.gallery.filter((item) => currentChatId && String(item?.chatId || '') === currentChatId)
        : [];
    const previousImageEnabled = settingsSnapshot.use_previous_image === true;
    const optionalTools = normalizeExtraStoryTools(settingsSnapshot.extra_story_tools);
    const savedAppearanceEnabled = Boolean(capability) && optionalTools.enabled && optionalTools.appearanceMemory;
    const continuationIsCurrent = invocation === 'wand' && previousImageEnabled && continuation?.chatId && String(continuation.chatId) === String(getContext().chatId)
        && chatLifecycleEpoch.isCurrent(continuation.epoch) && continuation.selectedImage?.url;
    const previousImageGallery = previousImageEnabled
        ? (continuationIsCurrent
            ? [{ id: `story-memory:${continuation.artifactId}`, url: continuation.selectedImage.url, mimeType: continuation.selectedImage.mimeType || 'image/png', chatId: continuation.chatId }]
            : gallerySnapshot)
        : [];
    const hostAppearanceContext = captureHostAppearanceContext();
    const hostReferenceState = captureHostReferenceState(hostAppearanceContext);
    const appearanceReferenceState = savedAppearanceEnabled
        ? captureSavedAppearanceContributorState(settings, hostAppearanceContext, gallerySnapshot)
        : null;
    const appearanceIdentities = appearanceReferenceState?.identities || hostReferenceState.identities;
    const sceneSnapshot = buildSceneGenerationSnapshot({
        selectedPassage: scenePrompt.focusText,
        clickedMessage: { name: sender || '', mes: scenePrompt.sourceMessage },
        recentContext: recentMessages,
        identities: appearanceIdentities,
        priorStoryState: chat_metadata[SCENE_STATE_METADATA_KEY],
        settings: settingsSnapshot,
        castOverrides: effectiveCastOverrides,
    });
    const referenceContributorSnapshot = captureReferenceContributorSnapshot({
        referencesEnabled: Boolean(capability),
        avatarEnabled: settingsSnapshot.use_avatars === true,
        previousImageEnabled,
        savedAppearanceEnabled,
        host: hostReferenceState,
        previous: {
            item: previousImageGallery[0] || null,
            label: continuationIsCurrent ? 'selected story scene' : 'previous image',
        },
        appearance: appearanceReferenceState,
        sceneCast: sceneSnapshot.avatarSceneCast || [],
        castOverrides: sceneSnapshot.castOverrides || [],
    });
    const sceneMetadata = createSceneArtifactMetadata(sceneSnapshot);
    const scenePlan = { ...sceneMetadata, state: cloneSnapshot(sceneSnapshot.state), ...(sceneSnapshot.castOverrides?.length ? { castOverrides: cloneSnapshot(sceneSnapshot.castOverrides) } : {}) };
    // Preserve the story as the provider-facing source; derived scene facts
    // support reference selection without replacing the user's prose.
    if (invocation === 'wand' && chatPreferences.stagedSuggestion?.shot) {
        messageContent = `${messageContent}\n\n[Cinematic shot selected for this generation]: ${chatPreferences.stagedSuggestion.shot}`;
        chat_metadata[CHAT_CANON_KEY] = setChatWandPreferences(chat_metadata?.[CHAT_CANON_KEY], { stagedSuggestion: null });
        void saveChatConditional();
    }
    if (continuationIsCurrent && continuation.plan?.facts?.length) {
        const facts = continuation.plan.facts.map((fact) => fact?.text || fact?.value || fact?.label).filter(Boolean);
        if (facts.length) messageContent = `${messageContent}\n\n[Still-valid story facts]\n${facts.join('; ')}`;
    }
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
            thinkingLevel: settingsSnapshot.thinking_level, useGoogleSearch: settingsSnapshot.use_google_search,
            ...(sceneSnapshot.castOverrides?.length ? { castOverrides: cloneSnapshot(sceneSnapshot.castOverrides) } : {}),
        },
        policy: { source: 'manual', preflightAccepted, routeConfirmationAccepted: routeConfirmation.accepted === true },
    };
    privateGenerationCredentials.set(settingsSnapshot, Object.freeze({ apiKey: activeCredential, reverseProxy: oai_settings.reverse_proxy || '' }));
    return Object.freeze({
        planInput, providerRoute: cloneSnapshot(providerRoute), routeModel: cloneSnapshot(routeModel), settingsSnapshot,
        previousImageGallery,
        referencesEnabled: Boolean(capability), avatarEnabled: settingsSnapshot.use_avatars === true,
        previousImageEnabled, savedAppearanceEnabled,
        appearanceIdentities,
        referenceContributorSnapshot,
        customConnection: customConnection ? cloneSnapshot(customConnection) : null,
        confirmedRevision: routeConfirmation.confirmedRevision || '',
        storyMemoryContinuation: continuationIsCurrent ? cloneSnapshot(continuation) : null,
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
        const identities = capturedIdentities || getAppearanceIdentityChoices();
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
    const originChatId = request.target?.chatId ?? origin.chatId;
    const recoveryChat = {
        chatId: originChatId ?? null, groupId: origin.groupId || null,
        requestBody: origin.groupId ? { id: originChatId } : { avatar_url: origin.characters?.[origin.characterId]?.avatar, file_name: originChatId },
    };
    const routeConfirmation = await confirmCustomConnectionRoute(extension_settings[extensionName], request.source);
    if (String(getContext().chatId || '') !== String(originChatId || '')) throw new Error('The original chat is no longer active. No request was sent.');
    const snapshot = captureGenerationSnapshot(
        request.prompt,
        request.sender,
        request.messageId ?? null,
        request.focusText ?? null,
        request.target ?? null,
        request.source,
        routeConfirmation,
        pendingStoryMemoryContinuation,
    );
    const storyMemoryFeatureForGeneration = extraStoryToolEnabled('storyMemory') ? await ensureStoryMemoryFeature() : null;
    return Object.freeze({ ...snapshot, request, recoveryChat, storyMemoryFeatureForGeneration });
}

const referenceContributorPipeline = createReferenceContributorPipeline(createCapturedReferenceContributors({
    resolveAvatarReferences: (input) => selectSceneRelevantAvatarReferences({
        references: resolveHostAvatarIdentityReferences({
            identities: input.identities || [],
            activeCharacterAvatar: input.activeCharacterAvatar,
            personaAvatar: input.personaAvatar,
            groupCharacterAvatars: input.groupCharacterAvatars || [],
            sourcePreferences: input.sourcePreferences || {},
        }),
        sceneCast: input.sceneCast || [],
        castOverrides: input.castOverrides || [],
    }),
    materializeAvatarAssets: (input, references, context = {}) => materializeHostAvatarReferenceAssets({
        references,
        signal: context.signal,
        getCharacterAvatar: (identityId, signal) => materializeCapturedAvatarSource(input.assetSources?.[identityId], signal),
        getUserAvatar: (identityId, signal) => materializeCapturedAvatarSource(input.assetSources?.[identityId], signal),
    }),
    materializePreviousImage: (item, context = {}) => galleryItemToDataUrl(item, context.signal),
    resolveSavedAppearance: (input) => captureCanonForGeneration(input).canonSnapshot,
}));

async function collectSceneGenerationReferences(snapshot, _request, context = {}) {
        const { prompt, sender = null, messageId = null, focusText = null, target = null, source: invocation } = snapshot.request;
        const contributed = await referenceContributorPipeline.collect(snapshot.referenceContributorSnapshot, snapshot.request, context);
        notifyBrokenCanon(contributed.omissions.filter(isCanonReferenceOmission), (message) => toastr.info(message, 'Context Image Generation'));
        for (const notice of contributed.notices) toastr.info(notice.message || 'An optional reference was unavailable.', 'Context Image Generation');
        const appearanceTruths = [...new Map(contributed.truths.map((truth) => [truth.identityId, truth])).values()];
        const remembered = contributed.references.filter((reference) => reference.role === 'identity-look');
        const avatarReferences = contributed.references.filter((reference) => reference.role === 'host-avatar');
        const priorScene = contributed.references.filter((reference) => reference.role === 'legacy-previous' || reference.role === 'prior-scene');
        const continuityCandidates = buildContinuityReferenceCandidates({
            identities: snapshot.appearanceIdentities,
            truths: appearanceTruths,
            remembered,
            avatarReferences,
            priorScene,
            includeDescriptions: snapshot.settingsSnapshot.include_descriptions === true,
        }).map((candidate) => ({
            ...candidate,
            ...(contributed.assets?.[candidate.assetId]?.url ? { thumbnail: contributed.assets[candidate.assetId].url } : {}),
        }));
        const continuityReferencePlan = projectContinuityShelf({
            identities: snapshot.appearanceIdentities,
            truths: appearanceTruths,
            candidates: continuityCandidates,
            modelLimit: snapshot.planInput.provider.capabilities?.referenceImages?.maxCount,
            includeDescriptions: snapshot.settingsSnapshot.include_descriptions === true,
            includeAvatars: snapshot.avatarEnabled,
        });
        const appearanceDescription = appearanceTruths
            .filter((entry) => entry.description?.text)
            .map((entry) => `[${entry.identity?.label || entry.identityId} Appearance]: ${entry.description.text}`)
            .join('\n\n');
        const capturedBaseReferences = contributed.references;
        const dispatchPolicy = enforcePreviousImagePolicy({
            references: capturedBaseReferences,
            assets: contributed.assets,
            enabled: snapshot.settingsSnapshot.use_previous_image === true,
        });
        const assets = dispatchPolicy.assets;
        const policyReferences = dispatchPolicy.references;
        const policyCanonSnapshot = {
            ...(snapshot.planInput.canonSnapshot || {}),
            assets: dispatchPolicy.assets,
            references: dispatchPolicy.references.filter((reference) => reference.role === 'identity-look'),
            omissions: contributed.omissions,
        };
        const policyPlanInput = {
            ...snapshot.planInput,
            canonSnapshot: policyCanonSnapshot,
            references: dispatchPolicy.references,
            referencePlan: continuityReferencePlan,
            prompt: {
                ...snapshot.planInput.prompt,
                descriptionText: snapshot.settingsSnapshot.include_descriptions === true
                    ? [snapshot.planInput.prompt.descriptionText, appearanceDescription].filter(Boolean).join('\n\n')
                    : snapshot.planInput.prompt.descriptionText,
            },
        };
        const availableReferences = policyReferences.filter((reference) => !reference.assetId || assets[reference.assetId]);
        const missingReferenceOmissions = policyReferences.filter((reference) => reference.assetId && !assets[reference.assetId]).map((reference) => ({ id: reference.id, reason: 'asset-unavailable' }));
        const availableReferenceIds = availableReferences.map((reference) => reference.id);
        const plan = createGenerationPlan({ ...policyPlanInput, references: availableReferences, availableReferenceIds, referenceOmissions: [...contributed.omissions, ...missingReferenceOmissions] });
        const selectedProjection = projectSelectedReferenceAssets({ references: plan.references, assets });
        const dispatchCanonSnapshot = { ...policyCanonSnapshot, references: selectedProjection.references, assets: selectedProjection.assets };
        const dispatchPlanInput = {
            ...policyPlanInput,
            canonSnapshot: dispatchCanonSnapshot,
            // Rebuild from the exact selected set so the immutable provider plan,
            // message parts, and asset map cannot drift back to omitted identities.
            references: selectedProjection.references,
            referencePlan: policyPlanInput.referencePlan && typeof policyPlanInput.referencePlan === 'object'
                ? { ...policyPlanInput.referencePlan, selected: selectedProjection.references, omitted: cloneSnapshot(plan.referencePlan?.omitted || policyPlanInput.referencePlan.omitted || []) }
                : { selected: selectedProjection.references, omitted: [] },
        };
        const messages = await buildMessages(prompt, sender, messageId, focusText, invocation, plan, selectedProjection.assets);
        const dispatchedPlan = createGenerationPlan({
            ...dispatchPlanInput,
            availableReferenceIds: selectedProjection.references.map((reference) => reference.id),
            // Keep the exact first-plan omissions (provider cap, unavailable
            // asset, and policy decisions) attached to the final provider
            // plan; provisional candidates/assets are still projected out.
            referenceOmissions: cloneSnapshot(plan.referenceOmissions || []),
            messages,
        });
        const storyMemoryFeatureForGeneration = snapshot.storyMemoryFeatureForGeneration;
        const continuitySurface = cloneSnapshot({
            schema: 1,
            invocation,
            target,
            settings: {
                useAvatars: snapshot.settingsSnapshot.use_avatars === true,
                useDescriptions: snapshot.settingsSnapshot.include_descriptions === true,
            },
            identities: dispatchedPlan.identities,
            referencePlan: dispatchedPlan.referencePlan,
            referenceReceipt: compactReferenceReceipt(dispatchedPlan),
            scene: createSceneArtifactMetadata(dispatchedPlan.scene),
        });
        // Retain only the redacted Advanced projection; prompt/context/assets
        // must not survive the dispatch lifecycle in extension state.
        lastGenerationPlanInspection = inspectGenerationPlan(dispatchedPlan);
        const connection = snapshot.customConnection ? {
            ...snapshot.customConnection,
            providerId: dispatchedPlan.resolved.providerId,
            confirmedRevision: snapshot.confirmedRevision,
        } : {
            id: dispatchedPlan.resolved.connectionId,
            providerId: dispatchedPlan.resolved.providerId,
            kind: snapshot.providerRoute?.credentialKey ? 'browser-api-key' : 'sillytavern-proxy',
            enabled: true,
        };
        return { plan: dispatchedPlan, snapshot, messages, connection, continuitySurface, storyMemoryFeatureForGeneration };
}

const sceneGenerationDispatchContexts = new WeakMap();
const privateGenerationCredentials = new WeakMap();

function createSceneGenerationPlanAdapter({ references }) {
    sceneGenerationDispatchContexts.set(references.plan, references);
    return references.plan;
}

async function dispatchSceneGenerationPlan(dispatchedPlan, signal, execution = {}) {
    const context = sceneGenerationDispatchContexts.get(dispatchedPlan);
    if (!context) throw new Error('Scene generation dispatch context is unavailable.');
    const { snapshot, messages, connection, continuitySurface, storyMemoryFeatureForGeneration } = context;
    const privateExecution = privateGenerationCredentials.get(snapshot.settingsSnapshot);
    if (!privateExecution) throw new Error('Private generation execution context is unavailable.');
    const activeCredential = privateExecution.apiKey;
    try {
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
                mapAspectRatioToSize,
                telemetry: execution.telemetry,
            },
        });
        execution.retainArtifact?.(generated);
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
                __cigContinuitySnapshot: continuitySurface,
                __cigSceneMetadata: createSceneArtifactMetadata(dispatchedPlan.scene),
                __cigSceneState: cloneSnapshot(dispatchedPlan.scene?.state),
                ...(storyMemoryFeatureForGeneration ? { __cigStoryMemoryFacts: storyMemoryFeatureForGeneration.buildStoryMemoryFactSnapshot(dispatchedPlan.scene?.state) } : {}),
            }
            : generated;
    } catch (error) {
        throw attachNormalizedProviderError(error, { providerId: dispatchedPlan.resolved.providerId, modelId: dispatchedPlan.resolved.modelId, activeSecrets: [activeCredential, privateExecution.reverseProxy] });
    } finally {
        privateGenerationCredentials.delete(snapshot.settingsSnapshot);
        sceneGenerationDispatchContexts.delete(dispatchedPlan);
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
    coordinateEarly: (_key, run, plan) => {
        const execution = generationCoordinator.enqueue(plan, run);
        updateGenerationCancellationControl();
        return execution;
    },
    dispatch: dispatchSceneGenerationPlan,
    generationKey: (request) => getGenerationKey(request.prompt, request.messageId ?? null, request.target ?? null),
    normalizeError: (error) => attachNormalizedProviderError(error, { providerId: error?.providerId || 'unknown', modelId: error?.modelId }),
    artifactRecovery: {
        reserve: ({ snapshot, request }) => pendingArtifacts.reserve({ maxImageBytes: ARTIFACT_LIMITS.maxBytes, metadata: {
            prompt: request.prompt.slice(0, 200), target: request.target || null, chat: snapshot.recoveryChat,
        } }),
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
    if (!recovery && !extraStoryToolEnabled('gallery') && !extraStoryToolEnabled('appearanceMemory')) return;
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
        prompt: prompt.substring(0, 200),
        timestamp: Date.now(),
        messageId: messageId,
        ...(galleryChatId ? { chatId: galleryChatId } : {}),
        ...(sourceMetadata?.mimeType ? { mimeType: sourceMetadata.mimeType } : {}),
        ...(sourceMetadata ? { sourceMetadata } : {}),
    };
    const mutateGallery = () => {
        previouslyRendered = [...settings.gallery];
        const previousIndex = settings.gallery.findIndex(item => item?.id === galleryId);
        if (previousIndex >= 0) settings.gallery.splice(previousIndex, 1);
        settings.gallery.unshift(insertedItem);

        settings.gallery = trimGalleryToLimit(settings.gallery, MAX_GALLERY_SIZE, settings.rp_library).gallery;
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
    return insertedItem;
}

function createGalleryTile(item, index) {
    const thumb = $('<div class="cig_gallery_item"></div>')
        .attr('data-index', index)
        .attr('title', item.prompt || '');
    const preview = $('<button type="button" class="cig_gallery_preview" aria-label="View generated image">')
        .attr('data-index', index)
        .attr('title', 'View generated image');
    const image = $('<img>').attr({
        alt: item.prompt ? `Generated image: ${item.prompt}` : 'Generated image',
        loading: 'lazy',
        decoding: 'async',
    }).appendTo(preview);
    bindGalleryImage(image[0], item);
    preview.appendTo(thumb);
    const overlay = $('<div class="cig_gallery_item_overlay"></div>');
    $('<button type="button" class="cig_gallery_action cig_gallery_remember" title="Remember this look" aria-label="Remember this look">')
        .attr('data-index', index)
        .append($('<i class="fa-solid fa-user-pen" aria-hidden="true"></i>'))
        .appendTo(overlay);
    $('<button type="button" class="cig_gallery_action cig_gallery_delete" title="Delete image" aria-label="Delete image">')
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
    const visible = extraStoryToolEnabled('gallery') || hasRecoveryImages();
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

function getAppearanceIdentityChoices({ includeSavedAppearance = true, hostContext = null, libraryValue, chatStateValue } = {}) {
    const host = hostContext || captureHostAppearanceContext();
    const library = includeSavedAppearance ? (libraryValue ?? extension_settings[extensionName]?.rp_library) : undefined;
    const chatState = includeSavedAppearance ? (chatStateValue ?? chat_metadata?.[CHAT_CANON_KEY]) : undefined;
    const chatIdentities = includeSavedAppearance
        ? Object.values(library?.identities || {}).filter((identity) => identity.kind === 'npc' && identity.durable === false)
        : [];
    const choices = listAppearanceIdentityChoices({
        activeCharacter: host.activeCharacter,
        persona: host.persona,
        groupMembers: host.groupMembers,
        chatIdentities,
        library,
        currentChatId: host.currentChatId,
        chatState,
    });
    if (!includeSavedAppearance) return choices;
    // A persona avatar key is part of the stable identity ID. If this chat
    // already pinned a prior persona, keep that exact identity in the active
    // catalogue until the player deliberately replaces it.
    const canon = migrateChatCanon(chatState);
    const currentPersonaId = host.personaAvatar ? `user:${host.personaAvatar}` : 'user:display';
    const pinnedPersona = Object.values(canon.identityPins || {}).find((pin) => pin?.role === 'persona') || null;
    if (pinnedPersona && pinnedPersona.identityId !== currentPersonaId && !choices.some((identity) => identity.id === pinnedPersona.identityId)) {
        const pinnedHostKey = String(pinnedPersona.sourceId || pinnedPersona.identityId).replace(/^user:/u, '');
        const currentIndex = choices.findIndex((identity) => identity.kind === 'user');
        const pinned = { id: pinnedPersona.identityId, kind: 'user', label: 'Pinned persona', hostKey: pinnedHostKey, durable: true };
        if (currentIndex >= 0) choices.splice(currentIndex, 1, pinned); else choices.push(pinned);
    }
    return choices;
}

function continuityHostSources(hostContext = null) {
    const host = hostContext || captureHostAppearanceContext();
    return [host.activeCharacter, ...(host.groupMembers || []), host.persona].filter(Boolean);
}

function identityHostRecord(identity, { hostContext = null, chatState = null, allowAppearanceState = true } = {}) {
    const effectiveHostContext = hostContext || captureHostAppearanceContext();
    const effectiveChatState = allowAppearanceState ? (chatState ?? chat_metadata?.[CHAT_CANON_KEY]) : null;
    const id = String(identity?.id || '');
    const hostKey = String(identity?.hostKey || id.replace(/^(?:character|user):/u, '')).trim();
    const canon = allowAppearanceState ? migrateChatCanon(effectiveChatState) : null;
    const pin = allowAppearanceState ? getChatIdentityPin(canon, id, identity?.kind === 'user' ? 'persona' : identity?.kind) : null;
    const pinnedHostKey = pin?.sourceId === id ? String(pin.sourceId).replace(/^(?:character|user):/u, '') : '';
    const current = continuityHostSources(effectiveHostContext).find((record) => String(record.avatar || record.hostKey || '').trim() === hostKey);
    if (current) return current;
    if (pin?.identityId === id) return pinnedHostKey ? { avatar: pinnedHostKey } : null;
    return identity?.kind === 'user' ? { description: effectiveHostContext.persona?.description || '' } : null;
}

function continuityTruths(identities, { hostContext = null, chatState = null, allowAppearanceState = true } = {}) {
    const effectiveHostContext = hostContext || captureHostAppearanceContext();
    const effectiveChatState = allowAppearanceState ? (chatState ?? chat_metadata?.[CHAT_CANON_KEY]) : null;
    return buildAppearanceTruths({
        identities,
        sources: (identity) => {
            const record = identityHostRecord(identity, { hostContext: effectiveHostContext, chatState: effectiveChatState, allowAppearanceState });
            if (!record) return {};
            const avatar = record.avatar
                ? { path: identity.kind === 'character' ? `/characters/${encodeURIComponent(record.avatar)}` : getAvatarPath(record.avatar), characterId: identity.id }
                : null;
            const source = allowAppearanceState ? getChatAppearanceSource(migrateChatCanon(effectiveChatState), identity.id, identity.kind === 'user' ? 'persona' : '') : null;
            return { avatar, description: record.description || '', sourcePreference: source?.sourceType || 'auto' };
        },
    });
}

function appearanceSourcePreferences(chatState = chat_metadata?.[CHAT_CANON_KEY]) {
    const canon = migrateChatCanon(chatState);
    return canon.appearanceSources || {};
}

function chatCastPreferences() {
    return getChatCastOverrides(chat_metadata?.[CHAT_CANON_KEY]);
}

async function persistCurrentChatCanon(candidate) {
    return persistChatCanonMetadata({
        metadata: chat_metadata,
        candidate,
        save: saveChatConditional,
    });
}

function chooseChatCastOverride(identityId, action) {
    const identity = getAppearanceIdentityChoices().find((entry) => entry.id === identityId);
    if (!identity) return { status: 'unavailable' };
    const candidate = setChatCastOverride(chat_metadata?.[CHAT_CANON_KEY], identity.id, action);
    void persistCurrentChatCanon(candidate);
    renderChatAppearanceSources();
    return { status: 'selected', identityId: identity.id, action };
}

function chooseAppearanceSource(identityId, sourceType) {
    const context = getContext();
    const identity = getAppearanceIdentityChoices().find((entry) => entry.id === identityId)
        || (identityId === `user:${user_avatar || 'display'}` ? { id: identityId, kind: 'user', hostKey: user_avatar || 'display', label: name1 || 'User' } : null)
        || (identityId === `character:${context.characters?.[context.characterId]?.avatar || ''}` ? { id: identityId, kind: 'character', hostKey: context.characters?.[context.characterId]?.avatar, label: context.name2 || 'Character' } : null);
    if (!identity || !['auto', 'avatar', 'description'].includes(sourceType)) return { status: 'unavailable' };
    const role = identity.kind === 'user' ? 'persona' : identity.kind;
    const next = setChatAppearanceSource(chat_metadata?.[CHAT_CANON_KEY], identity.id, { identityId: identity.id, sourceId: identity.id, sourceType, role });
    void persistCurrentChatCanon(next);
    renderChatAppearanceSources();
    return { status: 'selected', identityId: identity.id, sourceType };
}

function chooseIdentityPin(identityId, action = 'pin') {
    const identity = getAppearanceIdentityChoices().find((entry) => entry.id === identityId);
    if (!identity) return { status: 'unavailable' };
    const canon = migrateChatCanon(chat_metadata?.[CHAT_CANON_KEY]);
    const role = identity.kind === 'user' ? 'persona' : identity.kind;
    const currentPin = Object.values(canon.identityPins || {}).find((pin) => pin?.role === role) || getChatIdentityPin(canon, identity.id, role);
    if (action === 'unpin') {
        void persistCurrentChatCanon(clearChatIdentityPin(canon, currentPin?.identityId || identity.id));
    } else {
        if (currentPin && currentPin.identityId !== identity.id && typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm('Replace the pinned identity for this chat?')) return { status: 'cancelled' };
        void persistCurrentChatCanon(setChatIdentityPin(canon, identity.id, { sourceId: identity.id, role }));
    }
    renderChatAppearanceSources();
    return { status: action === 'unpin' ? 'unpinned' : 'pinned', identityId: identity.id };
}

function presentContinuityIdentities(message = null) {
    const choices = getAppearanceIdentityChoices();
    const context = getContext();
    const group = context.groups?.find((entry) => String(entry.id) === String(context.groupId));
    const groupKeys = new Set((group?.members || []).map((avatar) => String(avatar)));
    const isPresent = (identity) => identity.kind === 'character'
        && (!context.groupId || groupKeys.has(String(identity.hostKey)) || identity.hostKey === context.characters?.[context.characterId]?.avatar);
    const present = choices.filter((identity) => isPresent(identity) || (message?.is_user && identity.kind === 'user' && identity.hostKey === user_avatar));
    return present.filter((identity, index, all) => all.findIndex((item) => item.id === identity.id) === index);
}

function safeNpcId(chatId, name) {
    const chatPart = String(chatId || 'chat').replace(/[^a-zA-Z0-9_-]/gu, '-').slice(0, 80);
    const namePart = String(name || 'npc').trim().toLocaleLowerCase('und').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/gu, '').slice(0, 60) || 'npc';
    return `npc:${chatPart}:${namePart}`;
}

async function chooseAppearanceIdentity(defaultLabel = '') {
    const context = getContext();
    const choices = getAppearanceIdentityChoices();
    const content = document.createElement('div');
    content.className = 'cig_appearance_dialog';

    const description = document.createElement('p');
    description.textContent = 'Choose who this whole image represents. The extension will not guess from a multi-person image.';
    content.appendChild(description);

    const label = document.createElement('label');
    label.className = 'text_label';
    label.textContent = 'Identity';
    const select = document.createElement('select');
    select.className = 'text_pole';
    select.id = 'cig_appearance_identity';
    select.setAttribute('aria-label', 'Identity for saved appearance');
    for (const identity of choices) {
        const option = document.createElement('option');
        option.value = identity.id;
        option.textContent = identity.label;
        select.appendChild(option);
    }
    const npcOption = document.createElement('option');
    npcOption.value = '__chat_npc__';
    npcOption.textContent = 'Named NPC in this chat…';
    select.appendChild(npcOption);
    label.appendChild(select);
    content.appendChild(label);

    const npcLabel = document.createElement('label');
    npcLabel.className = 'text_label cig_appearance_npc_name';
    npcLabel.textContent = 'NPC name';
    npcLabel.hidden = true;
    const npcInput = document.createElement('input');
    npcInput.className = 'text_pole';
    npcInput.type = 'text';
    npcInput.maxLength = 80;
    npcInput.placeholder = 'e.g. The guard';
    npcInput.setAttribute('aria-label', 'Named NPC');
    npcLabel.appendChild(npcInput);
    content.appendChild(npcLabel);

    const lookLabel = document.createElement('label');
    lookLabel.className = 'text_label';
    lookLabel.textContent = 'Look name (optional)';
    const lookInput = document.createElement('input');
    lookInput.className = 'text_pole';
    lookInput.type = 'text';
    lookInput.maxLength = 120;
    lookInput.value = String(defaultLabel || '').slice(0, 120);
    lookInput.placeholder = 'e.g. Evening look';
    lookInput.setAttribute('aria-label', 'Optional look name');
    lookLabel.appendChild(lookInput);
    content.appendChild(lookLabel);

    select.addEventListener('change', () => {
        npcLabel.hidden = select.value !== '__chat_npc__';
        if (!npcLabel.hidden) npcInput.focus();
    });

    const popup = new Popup(content, POPUP_TYPE.TEXT, null, {
        okButton: 'Remember',
        cancelButton: 'Cancel',
        animation: 'fast',
    });
    const result = await popup.show();
    if (result !== POPUP_RESULT.AFFIRMATIVE) return null;
    if (select.value === '__chat_npc__') {
        const labelText = npcInput.value.trim();
        if (!labelText) {
            toastr.warning('Enter a name for the chat NPC.', 'Context Image Generation');
            return null;
        }
        return {
            identity: { id: safeNpcId(context.chatId, labelText), kind: 'npc', label: labelText, aliases: [labelText], chatId: context.chatId || null, durable: false },
            label: lookInput.value.trim() || defaultLabel || 'Saved appearance',
        };
    }
    const identity = choices.find((entry) => entry.id === select.value) || null;
    return identity ? { identity, label: lookInput.value.trim() || defaultLabel || 'Saved appearance' } : null;
}

function capturedChatTarget(identityId, expectedRevision, activeLookId, mediaTarget = null) {
    const context = getContext();
    const groupId = context.groupId || null;
    const requestBody = groupId
        ? { id: context.chatId }
        : { avatar_url: context.characters?.[context.characterId]?.avatar, file_name: context.chatId };
    return {
        chatId: context.chatId,
        groupId,
        identityId,
        expectedRevision,
        activeLookId,
        requestBody,
        chatData: cloneSnapshot(context.chat || []),
        metadata: cloneSnapshot(chat_metadata),
        ...(mediaTarget ? mediaTarget : {}),
        ...(mediaTarget && !mediaTarget.lookId && activeLookId ? { lookId: activeLookId } : {}),
    };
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

function currentVisibleCanonMedia(target) {
    const message = getContext().chat?.[Number(target?.messageId)];
    const media = message?.extra?.media;
    if (!Array.isArray(media)) return null;
    return media.find((entry) => buildVisibleCanonMediaArtifactId({ messageId: target.messageId, media: entry }) === target.artifactId && entry.url === target.mediaUrl) || null;
}

function visibleCanonCaptureIsCurrent(captured) {
    if (!chatCaptureIsCurrent(captured)) return false;
    return !captured.mediaTarget || Boolean(currentVisibleCanonMedia(captured.mediaTarget));
}

function visibleCanonMediaLinkSnapshot(target) {
    return currentVisibleCanonMedia(target)?.cig_visible_canon || null;
}

function setVisibleCanonMediaLink(target, link) {
    const message = getContext().chat?.[Number(target?.messageId)];
    const media = message?.extra?.media;
    if (!Array.isArray(media)) return false;
    const index = media.findIndex((entry) => buildVisibleCanonMediaArtifactId({ messageId: target.messageId, media: entry }) === target.artifactId && entry.url === target.mediaUrl);
    if (index < 0) return false;
    if (link) media[index] = linkVisibleCanonMediaArtifact(media[index], { messageId: target.messageId, identityId: link.identityId, lookId: link.lookId });
    else {
        const next = { ...media[index] };
        delete next.cig_visible_canon;
        delete next.cig_artifact_id;
        media[index] = next;
    }
    return true;
}

function visibleCanonPendingLink(captured, identityId, lookId, candidate, expectedFingerprint) {
    const target = captured?.mediaTarget;
    return target && {
        ...target,
        chatId: captured.chatId,
        identityId,
        lookId,
        epoch: captured.epoch,
        expectedFingerprint,
        candidate,
    };
}

function saveVisibleCanonChat() {
    return saveChatConditional();
}

function scheduleVisibleCanonPendingSettingsRetry(link) {
    setTimeout(async () => {
        const settings = extension_settings[extensionName];
        settings.visible_canon_pending = queueVisibleCanonPending(createVisibleCanonPendingState({ pending: settings.visible_canon_pending }), link).pending;
        try { await saveSettings(); }
        catch { scheduleVisibleCanonPendingSettingsRetry(link); }
    }, 1500);
}

function scheduleChatCanonReconciliation({ operationId, captured, target, candidate, identityId, expectedCurrentFingerprint, mediaTarget = null }) {
    const retry = () => {
        void reconcilePendingOperation(operationId, async () => {
            if (mediaTarget && visibleCanonCaptureIsCurrent(captured)) {
                chat_metadata[CHAT_CANON_KEY] = candidate;
                setVisibleCanonMediaLink(mediaTarget, { identityId, lookId: mediaTarget.lookId });
                await saveVisibleCanonChat(mediaTarget);
            }
            const bindingVerification = await verifyPersistedChatBinding({ target, fetchImpl: fetch, getHeaders: getRequestHeaders });
            const mediaVerification = mediaTarget
                ? await verifyPersistedChatMediaLink({ target: { ...target, ...mediaTarget }, fetchImpl: fetch, getHeaders: getRequestHeaders })
                : { status: 'confirmed' };
            const verification = bindingVerification.status === 'confirmed' && mediaVerification.status === 'confirmed'
                ? { status: 'confirmed', bindingVerification, mediaVerification }
                : { status: bindingVerification.status === 'indeterminate' || mediaVerification.status === 'indeterminate' ? 'indeterminate' : 'confirmed-absent', bindingVerification, mediaVerification };
            if (verification.status === 'confirmed' && visibleCanonCaptureIsCurrent(captured) && chatCanonRevisionFingerprint(chat_metadata[CHAT_CANON_KEY], identityId) === expectedCurrentFingerprint) {
                chat_metadata[CHAT_CANON_KEY] = candidate;
                if (mediaTarget) setVisibleCanonMediaLink(mediaTarget, { identityId, lookId: mediaTarget.lookId });
                renderAppearanceList();
            }
            return verification;
        }).then((result) => {
            if (result?.status !== 'confirmed') setTimeout(retry, 1500);
        });
    };
    setTimeout(retry, 1500);
}

async function resumePendingAppearanceOperations() {
    const settings = extension_settings[extensionName];
    const library = migrateAppearanceLibrary(settings?.rp_library);
    if (!Object.keys(library.operations || {}).length) return { status: 'nothing-to-do', library };
    if (Object.values(library.operations || {}).some((operation) => ['pending-migration', 'pending-clear'].includes(operation?.status))) {
        return runClearGalleryPreservingLooks({ gallery: settings.gallery || [], io: appearanceMigrationIo(), withinExclusive: true });
    }
    const result = await reconcileAppearanceOperations({
        library,
        verifyRevision: (revision) => verifyPersistedExtensionLibrary({ expectedRevision: revision, fetchImpl: fetch, getHeaders: getRequestHeaders }),
        saveLibrary: async (candidate) => { settings.rp_library = candidate; await saveSettings(); },
        verifySaved: (revision) => verifyPersistedExtensionLibrary({ expectedRevision: revision, fetchImpl: fetch, getHeaders: getRequestHeaders }),
        deleteFile: (url) => deleteAppearanceAssetFile(url, fetch, getRequestHeaders),
    });
    settings.rp_library = result.library;
    renderAppearanceList();
    return result;
}

function appearanceMigrationIo() {
    const settings = extension_settings[extensionName];
    return {
        runExclusive: (operation) => enqueueLibraryMutation(operation),
        readLibrary: async () => readPersistedExtensionLibrary({ fetchImpl: fetch, getHeaders: getRequestHeaders }),
        saveLibrary: async (library) => { settings.rp_library = library; await saveSettings(); },
        verifyLibrary: (revision) => verifyPersistedExtensionLibrary({ expectedRevision: revision, fetchImpl: fetch, getHeaders: getRequestHeaders }),
        readDataUrl: async (item) => {
            if (item.imageData) return `data:${item.mimeType || 'image/png'};base64,${item.imageData}`;
            const response = await fetch(item.url, { method: 'GET', headers: getRequestHeaders() });
            if (!response.ok) throw new Error('The legacy Gallery image could not be read.');
            return getBase64Async(await response.blob());
        },
        saveBase64: (data, folder, filename, extension) => saveBase64AsFile(data, folder, filename, extension),
        targetExists: async (url) => {
            try {
                const response = await fetch(url, { method: 'GET', headers: getRequestHeaders(), cache: 'no-store', redirect: 'error' });
                if (response.ok) return { status: 'confirmed-present' };
                if (response.status === 404) return { status: 'confirmed-absent' };
                return { status: 'indeterminate' };
            } catch (error) { return { status: 'indeterminate', error }; }
        },
        saveClearedState: async ({ library, gallery }) => { settings.rp_library = library; settings.gallery = gallery; await saveSettings(); },
        verifyClearedState: (revision) => verifyPersistedGalleryClear({ expectedRevision: revision, fetchImpl: fetch, getHeaders: getRequestHeaders }),
        setLocalState: ({ library, gallery }) => {
            settings.rp_library = library;
            settings.gallery = gallery;
            galleryRenderState.markDirty();
            galleryRenderState.refresh({ force: true });
            renderAppearanceList();
        },
        uuid: () => crypto.randomUUID(),
    };
}

async function persistOrphanCleanupRetry(libraryValue, url, { alreadyQueued = true, operationId = `orphan-cleanup:${crypto.randomUUID()}` } = {}) {
    const result = await persistOrphanCleanupRecovery({
        library: libraryValue,
        url,
        operationId,
        readLatest: async () => {
            const latest = await readPersistedExtensionLibrary({ fetchImpl: fetch, getHeaders: getRequestHeaders });
            return latest.status === 'confirmed' ? latest.library : libraryValue;
        },
        saveLibrary: async (candidate) => { extension_settings[extensionName].rp_library = candidate; await saveSettings(); },
        verifySaved: (revision) => verifyPersistedExtensionLibrary({ expectedRevision: revision, fetchImpl: fetch, getHeaders: getRequestHeaders }),
        alreadyQueued,
    });
    extension_settings[extensionName].rp_library = result.library;
    if (result.status === 'tracked') {
        scheduleLibraryPromotionReconciliation(operationId, result.library.revision);
    } else {
        scheduleOrphanCleanupPersistenceRetry(result.library, url, operationId);
    }
    return result;
}

function scheduleOrphanCleanupPersistenceRetry(library, url, operationId) {
    setTimeout(() => {
        void persistOrphanCleanupRetry(library, url, { alreadyQueued: false, operationId });
    }, 1500);
}

function scheduleLibraryPromotionReconciliation(operationId, _expectedRevision) {
    setTimeout(() => {
        void reconcilePendingOperation(operationId, async () => {
            return resumePendingAppearanceOperations();
        });
    }, 1500);
}

async function resumePendingVisibleCanonLinks() {
    const canon = migrateChatCanon(chat_metadata[CHAT_CANON_KEY]);
    const settings = extension_settings[extensionName];
    const currentChatId = getContext().chatId;
    const globalPending = createVisibleCanonPendingState({ pending: settings.visible_canon_pending }).pending;
    const globalSplit = splitVisibleCanonPendingByChat({ pending: globalPending }, currentChatId);
    const chatSplit = splitVisibleCanonPendingByChat({ pending: canon.visibleCanonPending }, currentChatId);
    const pendingState = createVisibleCanonPendingState({ pending: { ...globalSplit.active, ...chatSplit.active } });
    if (Object.keys(pendingState.pending).length === 0) return { status: 'nothing-to-do' };
    const pendingLinks = Object.values(pendingState.pending);
    const isCurrent = (link) => getContext().chatId === currentChatId && Boolean(currentVisibleCanonMedia(link));
    let replayedCanon = null;
    let replayIncomplete = false;
    const resumed = await resumeVisibleCanonPending(pendingState, async (link) => {
        if (!link.candidate?.revision || !link.expectedFingerprint) return { status: 'confirmed' };
        if (!currentVisibleCanonMedia(link)) return { status: 'stale' };
        const currentCanon = migrateChatCanon(chat_metadata[CHAT_CANON_KEY]);
        const currentFingerprint = chatCanonRevisionFingerprint(currentCanon, link.identityId);
        if (currentFingerprint !== link.expectedFingerprint && currentCanon.revision !== link.candidate.revision) return { status: 'confirmed' };
        const replayCandidate = finalizeVisibleCanonPendingReplay({
            currentCanon,
            replayedCanon: link.candidate,
            activePending: pendingState.pending,
        });
        chat_metadata[CHAT_CANON_KEY] = replayCandidate;
        const result = await reconcileVisibleCanonPendingLink(link, {
            isCurrent,
            save: async () => {
                setVisibleCanonMediaLink(link, { identityId: link.identityId, lookId: link.lookId });
                await saveVisibleCanonChat();
            },
            verify: async () => {
                const target = capturedChatTarget(link.identityId, link.candidate.revision, link.lookId, link);
                const binding = await verifyPersistedChatBinding({ target, fetchImpl: fetch, getHeaders: getRequestHeaders });
                const media = await verifyPersistedChatMediaLink({ target, fetchImpl: fetch, getHeaders: getRequestHeaders });
                return binding.status === 'confirmed' && media.status === 'confirmed'
                    ? { status: 'confirmed', binding, media }
                    : { status: binding.status === 'indeterminate' || media.status === 'indeterminate' ? 'indeterminate' : 'confirmed-absent', binding, media };
            },
        });
        if (result?.status === 'confirmed') replayedCanon = replayCandidate;
        else replayIncomplete = true;
        return result;
    }, { isCurrent });
    const activePending = resumed.state.pending;
    const nextGlobalPending = { ...globalSplit.foreign, ...chatSplit.foreign, ...activePending };
    const pendingChanged = JSON.stringify(pendingState.pending) !== JSON.stringify(activePending);
    const chatCleanupNeeded = !replayIncomplete && (Boolean(replayedCanon) || (Object.keys(chatSplit.active).length > 0 && pendingChanged));
    const settingsChanged = JSON.stringify(globalPending) !== JSON.stringify(nextGlobalPending);
    const lifecycleCurrent = pendingLinks.every(isCurrent);
    if (!lifecycleCurrent) return resumed;
    if (chatCleanupNeeded) {
        chat_metadata[CHAT_CANON_KEY] = finalizeVisibleCanonPendingReplay({
            currentCanon: migrateChatCanon(chat_metadata[CHAT_CANON_KEY]),
            replayedCanon,
            activePending,
        });
        await saveVisibleCanonChat();
    }
    if (settingsChanged) {
        settings.visible_canon_pending = nextGlobalPending;
        await saveSettings();
    }
    return resumed;
}

async function persistChatCanonChange({ captured, candidate, identityId, activeLookId, mediaTarget = null }) {
    const target = capturedChatTarget(identityId, candidate.revision, activeLookId, mediaTarget);
    const operationId = `chat-canon:${crypto.randomUUID()}`;
    const expectedCurrentFingerprint = chatCanonRevisionFingerprint(chat_metadata[CHAT_CANON_KEY], identityId);
    const linkedLookId = mediaTarget?.lookId || activeLookId;
    const pendingLink = visibleCanonPendingLink(captured, identityId, linkedLookId, candidate, expectedCurrentFingerprint);
    const candidateWithPending = pendingLink
        ? { ...candidate, visibleCanonPending: queueVisibleCanonPending(createVisibleCanonPendingState({ pending: candidate.visibleCanonPending }), pendingLink).pending }
        : candidate;
    if (pendingLink) {
        const settings = extension_settings[extensionName];
        settings.visible_canon_pending = queueVisibleCanonPending(createVisibleCanonPendingState({ pending: settings.visible_canon_pending }), pendingLink).pending;
        try {
            await saveSettings();
            const pendingVerification = await verifyPersistedVisibleCanonPending({ pending: pendingLink, fetchImpl: fetch, getHeaders: getRequestHeaders });
            if (pendingVerification.status !== 'confirmed') {
                scheduleVisibleCanonPendingSettingsRetry(pendingLink);
                return { status: 'indeterminate', message: 'Pending canon recovery was not confirmed; chat save deferred.' };
            }
        } catch {
            scheduleVisibleCanonPendingSettingsRetry(pendingLink);
            return { status: 'indeterminate', message: 'Pending canon recovery could not be recorded; chat save deferred.' };
        }
    }
    const previousState = () => ({ canon: chat_metadata[CHAT_CANON_KEY], mediaLink: mediaTarget ? visibleCanonMediaLinkSnapshot(mediaTarget) : null });
    return persistVerifiedChatMutation({
        captured,
        isCurrent: visibleCanonCaptureIsCurrent,
        getState: previousState,
        setState: (value) => {
            chat_metadata[CHAT_CANON_KEY] = value.canon;
            if (mediaTarget) setVisibleCanonMediaLink(mediaTarget, value.mediaLink);
        },
        nextState: { canon: candidateWithPending, mediaLink: pendingLink ? { artifactId: pendingLink.artifactId, identityId, lookId: linkedLookId } : previousState().mediaLink },
        getRevision: (value) => value?.canon?.revision,
        saveMetadata: () => saveVisibleCanonChat(mediaTarget),
        verify: async () => {
            const bindingVerification = await verifyPersistedChatBinding({ target, fetchImpl: fetch, getHeaders: getRequestHeaders });
            const mediaVerification = mediaTarget
                ? await verifyPersistedChatMediaLink({ target, fetchImpl: fetch, getHeaders: getRequestHeaders })
                : { status: 'confirmed' };
            if (bindingVerification.status === 'confirmed' && mediaVerification.status === 'confirmed') return { status: 'confirmed', bindingVerification, mediaVerification };
            return { status: bindingVerification.status === 'indeterminate' || mediaVerification.status === 'indeterminate' ? 'indeterminate' : 'confirmed-absent', bindingVerification, mediaVerification };
        },
        scheduleReconcile: () => scheduleChatCanonReconciliation({ operationId, captured, target, candidate: candidateWithPending, identityId, expectedCurrentFingerprint, mediaTarget: pendingLink || mediaTarget }),
        preservePendingState: Boolean(pendingLink),
    });
}

function appearanceFeatureController() {
    return createAppearanceFeatureController({
        isCurrent: chatCaptureIsCurrent,
        getFingerprint: (identityId) => chatCanonRevisionFingerprint(chat_metadata[CHAT_CANON_KEY], identityId),
        persistChat: ({ captured, candidate, identityId, activeLookId, mediaTarget }) => persistChatCanonChange({ captured, candidate, identityId, activeLookId, mediaTarget }),
        promoteLook: async ({ promoted }) => promoted,
        persistLibrary: async () => ({ status: 'confirmed' }),
    });
}

async function persistAppearanceLibraryMutation(mutate) {
    const settings = extension_settings[extensionName];
    const result = await runRebasedLibraryMutation({
        readLatest: async () => {
            const latest = await readPersistedExtensionLibrary({ fetchImpl: fetch, getHeaders: getRequestHeaders });
            return latest.status === 'confirmed' ? latest.library : settings.rp_library;
        },
        mutate: async (latest) => {
            const candidate = migrateAppearanceLibrary(await mutate(latest));
            candidate.revision = `appearance:${crypto.randomUUID()}`;
            return candidate;
        },
        saveLibrary: async (candidate) => { settings.rp_library = candidate; await saveSettings(); },
        verifySaved: (candidate) => verifyPersistedExtensionLibrary({ expectedRevision: candidate.revision, fetchImpl: fetch, getHeaders: getRequestHeaders }),
    });
    settings.rp_library = result.status === 'confirmed' ? result.library : result.candidate;
    return result;
}

function scheduleVisibleCanonGalleryLinkRetry({ artifactId, identityId, lookId }) {
    setTimeout(() => {
        void persistVisibleCanonGalleryLink({ artifactId, identityId, lookId, retry: false, notify: false });
    }, 1500);
}

async function persistVisibleCanonGalleryLink({ artifactId, identityId, lookId, retry = true, notify = true } = {}) {
    const settings = extension_settings[extensionName];
    const linkedIndex = (settings.gallery || []).findIndex((entry) => galleryArtifactKey(entry) === artifactId);
    if (linkedIndex < 0) return { status: 'confirmed-absent' };
    settings.gallery[linkedIndex] = linkVisibleCanonGalleryArtifact(settings.gallery[linkedIndex], { identityId, lookId });
    try {
        await saveSettings();
        const verification = await verifyPersistedGalleryArtifact({ artifactId, expectedIdentityId: identityId, expectedLookId: lookId, fetchImpl: fetch, getHeaders: getRequestHeaders });
        if (verification.status !== 'confirmed' && retry) scheduleVisibleCanonGalleryLinkRetry({ artifactId, identityId, lookId });
        if (verification.status !== 'confirmed' && notify) toastr.info('The selected identity link is pending persistence and will be retried shortly.', 'Context Image Generation');
        return verification;
    } catch (error) {
        if (retry) scheduleVisibleCanonGalleryLinkRetry({ artifactId, identityId, lookId });
        if (notify) {
            toastr.info('The selected identity link is pending persistence and will be retried shortly.', 'Context Image Generation');
            debugLog.warn('legacy-link-pending');
        }
        return { status: 'indeterminate', error };
    }
}

async function rememberGalleryAppearance(index, mediaTarget = null) {
    const settings = extension_settings[extensionName];
    const item = settings.gallery?.[index];
    if (!item) return;
    if (!mediaTarget && item.messageId !== null && item.messageId !== undefined) mediaTarget = visibleCanonMediaTarget(item.messageId, item.url);
    const captured = { chatId: getContext().chatId, epoch: chatLifecycleEpoch.capture(), ...(mediaTarget ? { mediaTarget } : {}) };
    const selection = await chooseAppearanceIdentity(item.prompt || 'Saved appearance');
    if (!selection) return;
    const { identity, label } = selection;
    if (getContext().chatId !== captured.chatId || !chatLifecycleEpoch.isCurrent(captured.epoch)) {
        toastr.info('The chat changed before the look was saved. Please try again in the intended chat.', 'Context Image Generation');
        return;
    }

    const activation = await runRememberAppearance({
        captured, identity, label, item,
        io: {
            isCurrent: visibleCanonCaptureIsCurrent,
            runExclusive: (operation) => enqueueLibraryMutation(operation),
            readLibrary: async () => {
                const authoritative = await readPersistedExtensionLibrary({ fetchImpl: fetch, getHeaders: getRequestHeaders });
                if (authoritative.status === 'confirmed') settings.rp_library = migrateAppearanceLibrary(authoritative.library);
                return authoritative;
            },
            readDataUrl: async (galleryItem) => {
                if (galleryItem.imageData) return `data:${galleryItem.mimeType || 'image/png'};base64,${galleryItem.imageData}`;
                const response = await fetch(galleryItem.url);
                if (!response.ok) throw new Error('The Gallery image could not be read.');
                if (!chatCaptureIsCurrent(captured)) throw new Error('The chat changed before the Gallery image could be promoted.');
                const blob = await response.blob();
                if (!chatCaptureIsCurrent(captured)) throw new Error('The chat changed before the Gallery image could be promoted.');
                return getBase64Async(blob);
            },
            saveBase64: (data, folder, filename, extension) => saveBase64AsFile(data, folder, filename, extension),
            saveLibrary: async (library) => { settings.rp_library = library; await saveSettings(); },
            verifyLibrary: (revision) => verifyPersistedExtensionLibrary({ expectedRevision: revision, fetchImpl: fetch, getHeaders: getRequestHeaders }),
            deleteAppearanceFile: (url) => deleteAppearanceAssetFile(url, fetch, getRequestHeaders),
            persistOrphanCleanup: ({ library, url }) => persistOrphanCleanupRetry(library, url),
            setLocalLibrary: (library) => { settings.rp_library = library; },
            scheduleLibraryReconciliation: ({ operationId, revision }) => scheduleLibraryPromotionReconciliation(operationId, revision),
            getChatCanon: () => chat_metadata[CHAT_CANON_KEY],
            persistChat: ({ candidate, activeLookId }) => persistChatCanonChange({ captured, candidate, identityId: identity.id, activeLookId, mediaTarget: captured.mediaTarget }),
            uuid: () => crypto.randomUUID(),
            now: () => Date.now(),
        },
    });
    if (!mediaTarget && activation.promoted?.look?.id && ['confirmed', 'alternate'].includes(activation.status)) {
        const artifactId = galleryArtifactKey(item);
        await persistVisibleCanonGalleryLink({ artifactId, identityId: identity.id, lookId: activation.promoted.look.id });
    }
    renderAppearanceList();
    if (activation.status === 'confirmed' || activation.status === 'alternate') toastr.success(activation.message, 'Context Image Generation');
    else if (activation.status === 'confirmed-absent') toastr.warning(activation.message, 'Context Image Generation');
    else toastr.info(activation.message, 'Context Image Generation');
    return { activation, identityId: identity.id, lookId: activation.promoted?.look?.id || null };
}

function renderChatAppearanceSources() {
    const list = $('#cig_chat_appearance_sources_list');
    if (!list.length) return;
    list.empty();
    const castHost = $('#cig_chat_cast_corrections');
    const identities = getAppearanceIdentityChoices().filter((identity) => ['character', 'user', 'npc'].includes(identity.kind));
    const canon = migrateChatCanon(chat_metadata?.[CHAT_CANON_KEY]);
    if (!identities.length) {
        $('<p>').text('No current character or persona identity is available.').appendTo(list);
        castHost.html(renderCastCorrectionControls({ identities: [], overrides: chatCastPreferences() }));
        $('#cig_reference_readiness').empty().prop('hidden', true);
        return;
    }
    const currentPersonaId = `user:${user_avatar || 'display'}`;
    const pinnedPersona = Object.values(canon.identityPins || {}).find((entry) => entry?.role === 'persona');
    if (pinnedPersona && pinnedPersona.identityId !== currentPersonaId && !identities.some((identity) => identity.id === currentPersonaId)) {
        identities.push({ id: currentPersonaId, kind: 'user', label: name1 || 'User', hostKey: user_avatar || 'display', durable: true });
    }
    for (const identity of identities) {
        const source = getChatAppearanceSource(canon, identity.id, identity.kind === 'user' ? 'persona' : identity.kind);
        const truth = continuityTruths([identity])[0];
        const selected = source?.sourceType || truth?.sourcePreference || 'auto';
        const row = $('<div class="cig_chat_appearance_row"></div>').attr('data-identity-id', identity.id);
        const controlId = `cig_chat_source_${identity.id.replace(/[^A-Za-z0-9_-]/g, '_')}`;
        const label = $('<label>').attr('for', controlId).text(identity.label || identity.id);
        const pin = Object.values(canon.identityPins || {}).find((entry) => entry?.role === (identity.kind === 'user' ? 'persona' : identity.kind)) || getChatIdentityPin(canon, identity.id, identity.kind === 'user' ? 'persona' : identity.kind);
        $('<small>').text(`${truth?.sourceType === 'none' ? 'Not ready' : `${truth?.sourceType || 'auto'} ready`}${pin?.identityId === identity.id ? ' · Pinned in this chat.' : ' · Follows this chat identity.'}`).appendTo(label);
        const select = $('<select class="cig-setting cig_chat_appearance_select"></select>').attr({ id: controlId, 'aria-label': `Appearance source for ${identity.label || identity.id}`, 'data-cig-chat-appearance-source': identity.id });
        for (const option of [['auto', 'Auto (recommended)'], ['avatar', 'Avatar'], ['description', 'Description']]) $('<option>').val(option[0]).text(option[1]).prop('selected', selected === option[0]).appendTo(select);
        row.append(label, select);
        if (pin?.identityId === identity.id) $('<button type="button" class="menu_button cig_chat_appearance_pin">Unpin</button>').attr({ 'data-cig-chat-appearance-pin': identity.id, 'data-cig-chat-appearance-pin-action': 'unpin', 'aria-label': `Unpin ${identity.label || identity.id} for this chat` }).appendTo(row);
        else if (pin && pin.role === (identity.kind === 'user' ? 'persona' : identity.kind)) $('<button type="button" class="menu_button cig_chat_appearance_pin">Replace pinned identity</button>').attr({ 'data-cig-chat-appearance-pin': identity.id, 'data-cig-chat-appearance-pin-action': 'pin', 'aria-label': `Replace pinned identity with ${identity.label || identity.id}` }).appendTo(row);
        else $('<button type="button" class="menu_button cig_chat_appearance_pin">Pin this identity</button>').attr({ 'data-cig-chat-appearance-pin': identity.id, 'data-cig-chat-appearance-pin-action': 'pin', 'aria-label': `Pin ${identity.label || identity.id} for this chat` }).appendTo(row);
        list.append(row);
    }
    const currentSettings = extension_settings[extensionName] || {};
    const truths = continuityTruths(identities);
    const context = getContext();
    const activeCharacter = context.characters?.[context.characterId] || null;
    const group = context.groups?.find((entry) => String(entry.id) === String(context.groupId));
    const avatarReferences = currentSettings.use_avatars === true
        ? resolveHostAvatarIdentityReferences({
            identities,
            activeCharacterAvatar: activeCharacter?.avatar,
            personaAvatar: user_avatar,
            groupCharacterAvatars: group?.members || [],
            sourcePreferences: appearanceSourcePreferences(),
        })
        : [];
    const candidates = buildContinuityReferenceCandidates({
        identities,
        truths,
        remembered: canon.references || [],
        avatarReferences,
        includeDescriptions: currentSettings.include_descriptions === true,
    });
    const capability = getSelectedReferenceCapability(currentSettings);
    const staged = pendingStoryMemoryContinuation
        && String(pendingStoryMemoryContinuation.chatId || '') === String(context.chatId || '')
        && chatLifecycleEpoch.isCurrent(pendingStoryMemoryContinuation.epoch)
        ? { artifactId: pendingStoryMemoryContinuation.artifactId, title: 'Selected Story Memory scene' }
        : null;
    const readiness = projectReferenceReadiness({
        identities,
        truths,
        candidates,
        modelMax: capability?.maxCount,
        stagedPreviousImage: staged,
        previousImageEnabled: currentSettings.use_previous_image === true,
        allowAvatars: currentSettings.use_avatars === true,
        allowDescriptions: currentSettings.include_descriptions === true,
        sourcePreferences: appearanceSourcePreferences(),
    });
    $('#cig_reference_readiness').html(renderReferenceReadiness(readiness)).prop('hidden', !readiness);
    castHost.html(renderCastCorrectionControls({ identities, overrides: chatCastPreferences() }));
}

function renderExtraStoryTools() {
    const extras = extraStoryTools();
    $('#cig_extra_story_tools_enabled').prop('checked', extras.enabled);
    $('#cig_extra_story_tools_options').prop('hidden', !extras.enabled);
    for (const [id, key] of [['cig_extra_story_memory', 'storyMemory'], ['cig_extra_appearance_memory', 'appearanceMemory'], ['cig_extra_cinematic', 'cinematic'], ['cig_extra_iteration', 'iteration'], ['cig_extra_gallery', 'gallery']]) {
        $(`#${id}`).prop('checked', extras[key] === true);
    }
    $('#cig_story_memory').prop('hidden', !extraStoryToolEnabled('storyMemory'));
    $('#cig_appearances').prop('hidden', !extraStoryToolEnabled('appearanceMemory'));
    $('#cig_gallery').prop('hidden', !extraStoryToolEnabled('gallery') && !hasRecoveryImages());
    $('#cig_extra_story_tools_status').text(extras.enabled ? 'Choose the individual tools you want below.' : 'Extra story tools are off. The wand, visual style, and current chat characters remain available.');
}

async function setExtraStoryTools(patch = {}) {
    const current = extraStoryTools();
    const next = normalizeExtraStoryTools({ ...current, ...patch });
    extension_settings[extensionName].extra_story_tools = next;
    saveSettingsDebounced();
    renderExtraStoryTools();
    if (extraStoryToolEnabled('storyMemory')) await storyMemoryLifecycle.enable();
    else {
        await storyMemoryLifecycle.disable();
    }
    if (extraStoryToolEnabled('cinematic')) await cinematicLifecycle.enable();
    else await cinematicLifecycle.disable();
    if (!extraStoryToolEnabled('appearanceMemory')) renderAppearanceList();
    if (!extraStoryToolEnabled('gallery')) galleryRenderState.markDirty();
    if (extraStoryToolEnabled('gallery')) galleryRenderState.refresh({ force: true });
    if (extraStoryToolEnabled('appearanceMemory')) renderAppearanceList();
    if (extraStoryToolEnabled('cinematic')) renderCinematicSuggestion();
    if (extraStoryToolEnabled('storyMemory')) refreshStoryMemorySurface();
}

function renderAppearanceList(lifecycleView = null) {
    const visible = extraStoryToolEnabled('appearanceMemory');
    $('#cig_appearances').prop('hidden', !visible);
    if (!visible) return;
    const settings = extension_settings[extensionName] || {};
    const currentChatIdForAppearance = String(lifecycleView?.chatId ?? getContext().chatId ?? '');
    const hasCurrentChatImage = (settings.gallery || []).some((item) => currentChatIdForAppearance && String(item?.chatId || '') === currentChatIdForAppearance);
    $('#cig_appearance_remember_latest').prop('hidden', !hasCurrentChatImage);
    const list = $('#cig_appearance_list').empty();
    const empty = $('#cig_appearance_empty');
    const library = migrateAppearanceLibrary(settings.rp_library);
    const materialized = materializeAppearanceAssets(library, settings.gallery || []);
    const available = new Set(Object.keys(materialized.assets));
    const currentChatId = lifecycleView?.chatId ?? getContext().chatId;
    const chatState = lifecycleView && Object.hasOwn(lifecycleView, 'chatState')
        ? lifecycleView.chatState
        : chat_metadata[CHAT_CANON_KEY];
    const entries = listVisibleAppearanceEntries(library, { currentChatId });
    const canon = migrateChatCanon(chatState);
    empty.toggle(entries.length === 0);
    for (const { identity, look } of entries) {
        const binding = getChatBinding(canon, identity.id);
        const effectiveLookId = binding?.activeLookId || identity.activeLookId;
        const active = effectiveLookId === look.id;
        const actionState = projectAppearanceLookActionState(library, look.id, available.has(look.assetId));
        const isAvailable = actionState.available;
        const row = $('<div class="cig_appearance_item" role="listitem"></div>')
            .attr('data-identity-id', identity.id)
            .attr('data-look-id', look.id);
        const text = $('<div class="cig_appearance_item_text"></div>');
        $('<span>').text(`${identity.label}: ${look.label}`).appendTo(text);
        if (active) {
            $('<small class="cig_appearance_active">Active in this chat</small>').appendTo(text);
            if (binding?.isLocked) $('<small class="cig_appearance_locked">Locked for this chat</small>').appendTo(text);
        }
        if (!isAvailable) $('<small>').text(actionState.deleting ? 'Saved look deletion in progress' : 'Saved look unavailable').appendTo(text);
        if (!active && isAvailable) {
            const useLabel = `Use ${look.label} for ${identity.label}`;
            $('<button type="button" class="menu_button cig_appearance_use" title="Use this appearance" aria-label="Use this appearance">')
                .text('Use in this chat')
                .attr({ title: useLabel, 'aria-label': useLabel })
                .appendTo(row);
        } else if (active && isAvailable) {
            const lockLabel = binding?.isLocked ? 'Unlock' : 'Lock for this chat';
            $('<button type="button" class="menu_button cig_appearance_lock">')
                .text(lockLabel)
                .attr({ 'aria-pressed': binding?.isLocked ? 'true' : 'false', 'aria-label': lockLabel })
                .appendTo(row);
            if (binding) {
                $('<button type="button" class="menu_button cig_appearance_stop">')
                    .text('Stop using in this chat')
                    .attr({ title: `Stop using ${look.label} in this chat`, 'aria-label': `Stop using ${look.label} in this chat` })
                    .appendTo(row);
            }
        }
        if (isAvailable) {
            const deleteLabel = `Delete ${look.label} everywhere for ${identity.label}`;
            $('<button type="button" class="menu_button cig_appearance_delete_everywhere">')
                .text('Delete saved look everywhere…')
                .attr({ title: deleteLabel, 'aria-label': deleteLabel })
                .appendTo(row);
        }
        row.prepend(text);
        list.append(row);
    }
}

// Keep a selection across message-menu clicks, which can collapse the native
// browser selection before the wand's click handler gets to read it.
let pendingWandSelection = null;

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

    const charName = context.name2 || 'Character';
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
    const stagedContinuationAtStart = pendingStoryMemoryContinuation ? cloneSnapshot(pendingStoryMemoryContinuation) : null;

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
        if (attached === true && stagedContinuationAtStart
            && pendingStoryMemoryContinuation?.chatId === stagedContinuationAtStart.chatId
            && pendingStoryMemoryContinuation?.epoch === stagedContinuationAtStart.epoch
            && pendingStoryMemoryContinuation?.artifactId === stagedContinuationAtStart.artifactId
            && pendingStoryMemoryContinuation?.stageToken === stagedContinuationAtStart.stageToken
            && String(getContext().chatId || '') === String(stagedContinuationAtStart.chatId || '')
            && chatLifecycleEpoch.isCurrent(attachmentLifecycleEpoch)) {
            pendingStoryMemoryContinuation = null;
        }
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
                title: sourcePrompt.substring(0, 100),
                source: MEDIA_SOURCE.GENERATED,
                cig_owner: extensionName,
                ...(recoveryId ? { cig_artifact_id: recoveryId } : {}),
                ...(result.__cigContinuitySnapshot ? { cig_continuity_snapshot: cloneSnapshot(result.__cigContinuitySnapshot) } : {}),
                ...(result.__cigSceneMetadata ? { cig_scene_inspection: cloneSnapshot(result.__cigSceneMetadata) } : {}),
                ...(Array.isArray(result.__cigStoryMemoryFacts) && result.__cigStoryMemoryFacts.length ? { cig_story_memory_facts: cloneSnapshot(result.__cigStoryMemoryFacts) } : {}),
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
        if (id) await persistPendingToGallery(id);
        else await addToGallery(artifact.imageData, plan.prompt.sourceMessage, null, null, { mimeType: artifact.mimeType });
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
    if (!pendingArtifacts.hasRetained()) return false;
    toastr.info('Save or discard the unsaved images before deleting Gallery history.', 'Context Image Generation');
    return true;
}

async function clearGallery() {
    if (guardPendingGalleryChanges()) return;
    const settings = extension_settings[extensionName];
    if (!await confirmDestructiveAction('Clear Gallery history? Remembered appearances will remain saved.', 'Clear Gallery')) return;
    if (guardPendingGalleryChanges()) return;
    const result = await enqueueGalleryWrite(() => guardPendingGalleryChanges()
        ? { status: 'blocked', message: 'Unsaved images must be saved or discarded first.' }
        : runClearGalleryPreservingLooks({ gallery: settings.gallery || [], io: appearanceMigrationIo() }));
    if (result.status !== 'confirmed') {
        toastr.info(result.message, 'Context Image Generation');
        return;
    }
    toastr.success(result.message, 'Context Image Generation');
}

function removeRetiredMessageSurfaces() {
    $('.cig_visible_canon, .cig_scene_inspection, .cig_continuity_shelf').remove();
}

function viewGalleryImage(index) {
    const settings = extension_settings[extensionName];
    const item = settings.gallery[index];
    if (!item) return;
    const opener = document.activeElement;

    const popup = $(`
        <div class="cig_popup_overlay">
            <div class="cig_popup" role="dialog" aria-modal="true" aria-labelledby="cig_popup_title">
                <div class="cig_popup_header">
                    <h2 id="cig_popup_title"></h2>
                    <button type="button" class="cig_popup_close" aria-label="Close image preview"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
                </div>
                <img />
                <div class="cig_popup_prompt"></div>
            </div>
        </div>
    `);

    // Set text/attributes via jQuery so the prompt is escaped, never injected.
    popup.find('.cig_popup_header h2').text(`Image preview — ${new Date(item.timestamp).toLocaleString()}`);
    popup.find('.cig_popup img').attr({ alt: item.prompt ? `Generated image: ${item.prompt}` : 'Generated image' });
    popup.find('.cig_popup_prompt').text(item.prompt || '');
    const controller = createAccessibleDialogController({
        dialog: popup.find('.cig_popup')[0],
        opener,
        onDismiss: () => { galleryImageDisposers.get(popup.find('.cig_popup img')[0])?.(); popup.remove(); },
    });

    popup.on('click', '.cig_popup_close', function () {
        controller.dismiss();
    });
    popup.on('click', '.cig_popup_overlay', function (e) {
        if (e.target === this) controller.dismiss();
    });

    $('body').append(popup);
    bindGalleryImage(popup.find('.cig_popup img')[0], item, { group: 'viewer', forceVisible: true });
    controller.open();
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
    const settings = extension_settings[extensionName];
    const targetItem = settings.gallery[index];
    if (!targetItem) return;
    const targetArtifactId = galleryArtifactKey(targetItem);
    const protectedIds = getProtectedGalleryArtifactIds(settings.rp_library);
    const decision = applyGalleryImageDeletion({ gallery: settings.gallery, targetArtifactId, targetItem, protectedIds, confirmed: false });
    if (decision.decision === 'protected') {
        toastr.info('This image is remembered as an appearance. Remove that appearance first.', 'Context Image Generation');
        return;
    }
    if (decision.decision !== 'cancelled' || !await confirmDestructiveAction('Delete this generated image? This cannot be undone.', 'Delete image')) return;
    if (guardPendingGalleryChanges()) return;
    const deleted = await enqueueGalleryWrite(async () => {
        if (guardPendingGalleryChanges()) return false;
        const currentProtectedIds = getProtectedGalleryArtifactIds(settings.rp_library);
        const confirmed = applyGalleryImageDeletion({ gallery: settings.gallery, targetArtifactId, targetItem, protectedIds: currentProtectedIds, confirmed: true });
        if (confirmed.decision !== 'deleted') return false;
        settings.gallery = confirmed.gallery;
        await saveSettings();
        return true;
    });
    if (!deleted) return;
    removeGalleryTile(index);
    renderAppearanceList();
}

async function useAppearanceLook(identityId, lookId, mediaTarget = null) {
    const settings = extension_settings[extensionName];
    const identity = migrateAppearanceLibrary(settings.rp_library).identities[identityId];
    const look = identity?.looks.find((entry) => entry.id === lookId);
    const materialized = materializeAppearanceAssets(settings.rp_library, settings.gallery || []);
    if (!look || !projectAppearanceLookActionState(settings.rp_library, lookId, !!materialized.assets[look.assetId]).available) {
        toastr.info('Saved look unavailable.', 'Context Image Generation');
        return;
    }
    const canon = migrateChatCanon(chat_metadata[CHAT_CANON_KEY]);
    const captured = { chatId: getContext().chatId, epoch: chatLifecycleEpoch.capture(), fingerprint: chatCanonRevisionFingerprint(canon, identityId), ...(mediaTarget ? { mediaTarget } : {}) };
    const current = getChatBinding(canon, identityId);
    let confirmed = false;
    if (current?.isLocked && current.activeLookId !== lookId) {
        confirmed = await confirmDestructiveAction('Replace the locked look for this chat?', 'Use in this chat');
        if (!confirmed) return;
    }
    const action = await appearanceFeatureController().use({
        captured, identityId, activeLookId: look.id, baselineFingerprint: captured.fingerprint, mediaTarget,
        buildCandidate: () => {
            const selected = selectLookForChat(canon, identityId, { activeLookId: look.id, expectedAssetId: look.assetId, selectedAt: Date.now(), confirmed, expectedLookId: current?.activeLookId });
            return selected.status === 'selected' ? { ...selected.state, revision: `chat-canon:${crypto.randomUUID()}` } : null;
        },
    });
    if (action.status === 'confirmed') {
        renderAppearanceList();
        toastr.success(action.message, 'Context Image Generation');
    } else toastr.info(action.message, 'Context Image Generation');
}

async function toggleAppearanceLookLock(identityId, lookId, mediaTarget = null) {
    const settings = extension_settings[extensionName];
    const identity = migrateAppearanceLibrary(settings.rp_library).identities[identityId];
    const look = identity?.looks.find((entry) => entry.id === lookId);
    const materialized = materializeAppearanceAssets(settings.rp_library, settings.gallery || []);
    if (!look || !projectAppearanceLookActionState(settings.rp_library, lookId, !!materialized.assets[look.assetId]).available) {
        toastr.info('Saved look unavailable.', 'Context Image Generation');
        return;
    }
    const canon = migrateChatCanon(chat_metadata[CHAT_CANON_KEY]);
    const captured = { chatId: getContext().chatId, epoch: chatLifecycleEpoch.capture(), fingerprint: chatCanonRevisionFingerprint(canon, identityId), ...(mediaTarget ? { mediaTarget } : {}) };
    const binding = getChatBinding(canon, identityId);
    const actionName = binding?.isLocked ? 'unlock' : 'lock';
    const action = await appearanceFeatureController()[actionName]({
        captured, identityId, activeLookId: look.id, baselineFingerprint: captured.fingerprint, mediaTarget,
        buildCandidate: () => ({ ...(binding ? setChatLock(canon, identityId, !binding.isLocked) : setChatBinding(canon, identityId, { activeLookId: look.id, expectedAssetId: look.assetId, isLocked: true, selectedAt: Date.now() })), revision: `chat-canon:${crypto.randomUUID()}` }),
    });
    if (action.status === 'confirmed') {
        renderAppearanceList();
        toastr.success(action.message, 'Context Image Generation');
    } else toastr.info(action.message, 'Context Image Generation');
}

async function stopAppearanceLook(identityId, lookId, mediaTarget = null) {
    const settings = extension_settings[extensionName];
    const identity = migrateAppearanceLibrary(settings.rp_library).identities[identityId];
    const look = identity?.looks.find((entry) => entry.id === lookId);
    const actionState = projectAppearanceLookActionState(settings.rp_library, lookId, !!look && !!materializeAppearanceAssets(settings.rp_library, settings.gallery || []).assets[look?.assetId]);
    if (!actionState.available) {
        toastr.info('Saved look unavailable.', 'Context Image Generation');
        return;
    }
    const canon = migrateChatCanon(chat_metadata[CHAT_CANON_KEY]);
    const captured = { chatId: getContext().chatId, epoch: chatLifecycleEpoch.capture(), ...(mediaTarget ? { mediaTarget } : {}) };
    const result = await runStopUsingInChat({
        captured, identityId, canon,
        io: {
            isCurrent: chatCaptureIsCurrent,
            persistChat: ({ candidate }) => persistChatCanonChange({ captured, candidate, identityId, activeLookId: null, mediaTarget }),
            uuid: () => crypto.randomUUID(),
        },
    });
    if (result.status === 'confirmed') {
        renderAppearanceList();
        toastr.success(result.message, 'Context Image Generation');
    } else toastr.info(result.message, 'Context Image Generation');
}

function visibleCanonMediaTarget(messageId, mediaUrl) {
    const message = getContext().chat?.[Number(messageId)];
    const media = message?.extra?.media;
    if (!Array.isArray(media)) return null;
    const item = media.find((entry) => entry?.url === mediaUrl);
    if (!item) return null;
    return { messageId: Number(messageId), mediaUrl, artifactId: buildVisibleCanonMediaArtifactId({ messageId, media: item }) };
}

async function onCigMessageRendered(messageId) {
    injectMessageButton(messageId);
    if (extraStoryToolEnabled('cinematic')) await cinematicLifecycle.run(() => observeCinematicMessage(messageId));
}

jQuery(async () => {
    debugLog.info('extension-started');
    removeRetiredMessageSurfaces();

    try {
        const response = await fetch(`/scripts/extensions/third-party/${extensionName}/settings.html`);
        if (!response.ok) throw new Error(`Failed to load template: ${response.status}`);
        const settingsHtml = await response.text();
        $('#extensions_settings').append(settingsHtml);
        if (!document.getElementById('cig_cast_settings_styles')) {
            const castStyle = document.createElement('style');
            castStyle.id = 'cig_cast_settings_styles';
            castStyle.textContent = `${CAST_CORRECTION_SETTINGS_CSS}${REFERENCE_READINESS_CSS}${REFERENCE_RECEIPT_CSS}`;
            document.head.appendChild(castStyle);
        }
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
        if (selectedTab === 'images-cast') renderImagesCastSettings({ force: true });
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
        if (selectedTab === 'images-cast') renderImagesCastSettings({ force: true });
        nextTab.trigger('focus');
    });

    $('#cig_settings > .inline-drawer > .inline-drawer-toggle').on('click', () => {
        setTimeout(async () => {
            const selectedTab = $('#cig_settings [data-cig-tab][aria-selected="true"]').attr('data-cig-tab');
            if (selectedTab === 'images-cast') renderImagesCastSettings();
        }, 0);
    });

    $('#cig_provider').on('change', function () { useImageConnection($(this).val()); });
    $('#cig_setup_fix').on('click', function () {
        const state = $(this).attr('data-readiness');
        if (state === 'needs-key') openConnectionEditor(extension_settings[extensionName].provider);
        else if (state === 'needs-provider') openConnectionEditor('');
        else $(state === 'needs-method' ? '#cig_model_method' : state === 'needs-model' ? '#cig_model' : '#cig_provider').trigger('focus');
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
    $('#cig_export_diagnostics').on('click', exportDiagnostics);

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
    $('#cig_model_method').on('change', function () { try { saveSelectedModelMethod($(this).val()); } catch (error) { showGenerationError(error, 'Save model method'); } });
    $('#cig_show_all_models').on('change', updateModelDropdown);
    $('#cig_model_search').off('input').on('input', updateModelDropdown);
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
        extension_settings[extensionName].use_avatars = $(this).prop('checked');
        renderChatAppearanceSources();
        saveSettingsDebounced();
    });

    $('#cig_include_descriptions').on('change', function () {
        extension_settings[extensionName].include_descriptions = $(this).prop('checked');
        renderChatAppearanceSources();
        saveSettingsDebounced();
    });

    $('#cig_use_previous_image').on('change', function () {
        extension_settings[extensionName].use_previous_image = $(this).prop('checked');
        extension_settings[extensionName].previous_image_opt_in_version = 1;
        if (!extension_settings[extensionName].use_previous_image) {
            // A staged Story Memory continuation is a reference candidate, so
            // turning the opt-in off must remove it from the next wand plan
            // immediately. Persisted Story Memory history remains untouched.
            pendingStoryMemoryContinuation = null;
        }
        renderChatAppearanceSources();
        saveSettingsDebounced();
    });

    $('#cig_extra_story_tools_enabled').on('change', async function () {
        await setExtraStoryTools({ enabled: $(this).prop('checked') });
    });
    const extraToolControls = {
        '#cig_extra_story_memory': 'storyMemory',
        '#cig_extra_appearance_memory': 'appearanceMemory',
        '#cig_extra_cinematic': 'cinematic',
        '#cig_extra_iteration': 'iteration',
        '#cig_extra_gallery': 'gallery',
    };
    for (const [selector, key] of Object.entries(extraToolControls)) {
        $(selector).on('change', async function () { await setExtraStoryTools({ [key]: $(this).prop('checked') }); });
    }
    $('#cig_extra_story_tools_disable_all').on('click', async function () {
        await setExtraStoryTools({ enabled: false });
    });

    $(document).on('change', '[data-cig-chat-appearance-source]', function (e) {
        e.preventDefault();
        try { chooseAppearanceSource($(this).attr('data-cig-chat-appearance-source'), String($(this).val() || 'auto')); }
        catch (error) { showGenerationError(error, 'Update chat appearance source'); }
    });

    $(document).on('change', '[data-cig-chat-cast-action]', function (e) {
        e.preventDefault();
        try {
            chooseChatCastOverride($(this).attr('data-cig-chat-cast-action'), String($(this).val() || 'auto'));
        } catch (error) { showGenerationError(error, 'Update current chat cast'); }
    });

    $(document).on('click', '[data-cig-chat-appearance-pin]', function (e) {
        e.preventDefault();
        try { chooseIdentityPin($(this).attr('data-cig-chat-appearance-pin'), $(this).attr('data-cig-chat-appearance-pin-action') || 'pin'); }
        catch (error) { showGenerationError(error, 'Update pinned identity'); }
    });

    $('#cig_retry_pending_scene_state').on('click', async () => { const result = await resumePendingSceneState({ reset: true }); toastr.info(result.scheduled ? 'Pending chat save retry scheduled.' : 'No safely identifiable pending saves in this chat. Older pending data is kept.', 'Context Image Generation'); });

    $('#cig_debug_logging').on('change', function () { extension_settings[extensionName].debug_logging = this.checked; saveSettingsDebounced(); });

    $('#cig_system_instruction').on('input', function () {
        extension_settings[extensionName].system_instruction = $(this).val();
        saveSettingsDebounced();
    });

    $('#cig_clear_gallery').on('click', clearGallery);

    $(document).on('click', '.cig_gallery_preview', function () {
        const index = $(this).data('index');
        viewGalleryImage(index);
    });

    $(document).on('click', '.cig_gallery_remember', async function (e) {
        e.stopPropagation();
        const index = $(this).data('index');
        try {
            await rememberGalleryAppearance(index);
        } catch (error) {
            showGenerationError(error, 'Remember appearance');
        }
    });

    $('#cig_appearance_remember_latest').on('click', async function () {
        const gallery = extension_settings[extensionName]?.gallery || [];
        const currentChatId = String(getContext().chatId || '');
        const index = gallery.findIndex((item) => currentChatId && String(item?.chatId || '') === currentChatId);
        if (index < 0) {
            toastr.info('Generate an image first.', 'Context Image Generation');
            return;
        }
        try { await rememberGalleryAppearance(index); }
        catch (error) { showGenerationError(error, 'Remember latest generated image'); }
    });

    $(document).on('click', '.cig_gallery_delete', async function (e) {
        e.stopPropagation();
        const index = $(this).data('index');
        await deleteGalleryImage(index);
    });

    $(document).on('click', '.cig_appearance_stop', async function (e) {
        e.stopPropagation();
        const row = $(this).closest('.cig_appearance_item');
        await stopAppearanceLook(row.attr('data-identity-id'), row.attr('data-look-id'));
    });

    $(document).on('click', '.cig_appearance_delete_everywhere', async function (e) {
        e.stopPropagation();
        const row = $(this).closest('.cig_appearance_item');
        const settings = extension_settings[extensionName];
        const identityId = row.data('identity-id');
        const lookId = row.data('look-id');
        const identity = migrateAppearanceLibrary(settings.rp_library).identities[identityId];
        const look = identity?.looks.find((entry) => entry.id === lookId);
        const actionState = projectAppearanceLookActionState(settings.rp_library, lookId, !!look && !!materializeAppearanceAssets(settings.rp_library, settings.gallery || []).assets[look?.assetId]);
        if (!actionState.available) { toastr.info('Saved look unavailable.', 'Context Image Generation'); return; }
        const plan = planGlobalLookDeletion(settings.rp_library, lookId);
        if (plan.decision === 'not-found') return;
        const warning = 'Delete this saved look everywhere? Other chats may use it. Affected chats will fall back to their avatar or description. This cannot be undone.';
        if (!await confirmDestructiveAction(warning, 'Delete saved look everywhere')) return;
        const operationId = `deletion:${crypto.randomUUID()}`;
        const result = await runGlobalLookDeletion({ lookId, operationId, io: {
            runExclusive: (operation) => enqueueLibraryMutation(operation),
            readLibrary: async () => readPersistedExtensionLibrary({ fetchImpl: fetch, getHeaders: getRequestHeaders }),
            saveLibrary: async (library) => { settings.rp_library = library; await saveSettings(); },
            verifyLibrary: (revision) => verifyPersistedExtensionLibrary({ expectedRevision: revision, fetchImpl: fetch, getHeaders: getRequestHeaders }),
            setLocalLibrary: (library) => { settings.rp_library = library; renderAppearanceList(); },
            deleteFile: (url) => deleteAppearanceFile({ url, fetchImpl: fetch, getHeaders: getRequestHeaders }),
            uuid: () => crypto.randomUUID(),
        } });
        if (result.status === 'confirmed') {
            renderAppearanceList();
            toastr.success(plan.sharedReferenceCount ? `Saved look deleted. ${plan.sharedReferenceCount} other saved look still uses the same file.` : result.message, 'Context Image Generation');
        } else {
            toastr.info(result.message || 'Saved look deletion will retry.', 'Context Image Generation');
        }
    });

    $(document).on('click', '.cig_appearance_use', async function (e) {
        e.stopPropagation();
        const row = $(this).closest('.cig_appearance_item');
        await useAppearanceLook(row.attr('data-identity-id'), row.attr('data-look-id'));
    });

    $(document).on('click', '.cig_appearance_lock', async function (e) {
        e.stopPropagation();
        const row = $(this).closest('.cig_appearance_item');
        await toggleAppearanceLookLock(row.attr('data-identity-id'), row.attr('data-look-id'));
    });

    $(document).on('click', '.cig_cinematic_suggestion [data-cig-cinematic-action]', async function (e) {
        e.preventDefault();
        e.stopPropagation();
        const action = $(this).attr('data-cig-cinematic-action');
        const suggestionId = $(this).attr('data-cig-cinematic-id');
        const input = $(this).closest('.cig_cinematic_suggestion').find('[data-cig-cinematic-adjust-input]').val();
        setBusyState(this, true, { busyTitle: 'Updating cinematic suggestion…' });
        try {
            const result = await cinematicUiController?.action(action, input, suggestionId);
            if (result?.status === 'failed' || result?.status === 'stale') toastr.info(result.reason || 'This suggestion is no longer current.', 'Context Image Generation');
            else if (result?.status === 'dismissed') toastr.info('Cinematic suggestion dismissed.', 'Context Image Generation');
        } catch (error) {
            showGenerationError(error, 'Cinematic suggestion');
        } finally {
            setBusyState(this, false);
        }
    });

    document.addEventListener('swiped-left', onCigImageGesture, true);
    document.addEventListener('swiped-right', onCigImageGesture, true);
    document.addEventListener('click', onCigImageArrowClick, true);

    eventSource.on(event_types.CHAT_CHANGED, async () => {
        sceneStateRetries.cancelAll();
        sceneRetryEntries.clear();
        chatLifecycleEpoch.advance();
        if (extraStoryToolEnabled('cinematic')) await cinematicLifecycle.run(() => { cinematicRuntime?.load({ chatId: getContext().chatId, epoch: chatLifecycleEpoch.capture() }); renderCinematicSuggestion(); });
        if (extraStoryToolEnabled('storyMemory')) await storyMemoryLifecycle.run(() => refreshStoryMemorySurface());
        setTimeout(async () => {
            injectAllMessageButtons();
            markImagesCastSettingsStale();
            schedulePendingRecovery();
        }, 100);
    });

    eventSource.on(event_types.CHAT_CREATED, async () => {
        sceneStateRetries.cancelAll();
        sceneRetryEntries.clear();
        chatLifecycleEpoch.advance();
        if (extraStoryToolEnabled('cinematic')) await cinematicLifecycle.run(() => { cinematicRuntime?.load({ chatId: getContext().chatId, epoch: chatLifecycleEpoch.capture() }); renderCinematicSuggestion(); });
        if (extraStoryToolEnabled('storyMemory')) await storyMemoryLifecycle.run(() => refreshStoryMemorySurface());
        setTimeout(async () => { injectAllMessageButtons(); markImagesCastSettingsStale(); }, 100);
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
