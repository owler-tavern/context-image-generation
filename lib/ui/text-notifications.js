// Force text rendering per call without changing the host's global Toastr settings.
export function createTextNotifications(toastr) {
    return Object.fromEntries(['error', 'info', 'warning', 'success'].map(level => [
        level, (message, title, options) => toastr[level](message, title, { ...options, escapeHtml: true }),
    ]));
}
