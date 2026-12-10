import { migrateProviderSettings } from './lib/providers/settings-migration.js';
import { appearanceLibraryEquivalent, extraStoryToolsEquivalent, loadExtensionSettings, persistExtensionSettings, providerSettingsEquivalent, removeRetiredGenerationDeadline, replaceWhenChanged } from './lib/settings-migration-change.js';
import { migrateAppearanceLibrary } from './lib/rp/appearance-library.js';
const STORY_MEMORY_SETTINGS_KEY = 'story_memory';
const extensionName = 'context-image-generation';
let extension_settings;
const saveSettingsDebounced = () => {};
const schedulePendingRecovery = () => {};
const $ = () => ({ val() { return this; }, prop() { return this; } });
const updateModelDropdown = () => {}, getProviderApiKey = () => '', toggleImageSizeVisibility = () => {}, toggleProviderSpecificSettings = () => {}, renderModelManager = () => {}, renderSetupReadiness = () => {}, renderSetupRuntimeIssue = () => {}, renderExtraStoryTools = () => {}, markImagesCastSettingsStale = () => {}, renderCustomConnectionEditor = () => {}, selectInitialSettingsTab = () => {};
const extraStoryToolEnabled = () => false;
const storyMemoryLifecycle = { enable() { throw new Error('host effect disabled'); } }, cinematicLifecycle = storyMemoryLifecycle;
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


const defaultSettings = {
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
    $('#cig_provider_api_key').val(getProviderApiKey(cigSettings, cigSettings.provider || 'makersuite'));
    $('#cig_aspect_ratio').val(extension_settings[extensionName].aspect_ratio);
    $('#cig_image_size').val(extension_settings[extensionName].image_size);
    $('#cig_thinking_level').val(extension_settings[extensionName].thinking_level);
    $('#cig_use_google_search').prop('checked', extension_settings[extensionName].use_google_search);
    $('#cig_use_avatars').prop('checked', extension_settings[extensionName].use_avatars);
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


export async function loadV25(settings) { extension_settings = { [extensionName]: structuredClone(settings) }; await loadSettings(); return extension_settings[extensionName]; }
