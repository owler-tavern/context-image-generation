/** Preserve an explicitly changed global preference when rolling back to v2.5. */
export function writeGlobalAvatarPreference(settings, enabled) {
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) throw new TypeError('Settings are required.');
    settings.use_avatars = enabled === true;
    for (const key of ['use_char_avatar','use_user_avatar']) {
        if (Object.hasOwn(settings,key)) settings[key] = settings.use_avatars;
    }
}
