const STALE_TARGET_TOAST = 'Image kept in the gallery because the original message is no longer active.';

// Optional Gallery work must not retain the generated payload or delay a confirmed chat save.
function recordOptionalGallery(addToGallery, notify, prompt, messageId, filePath, metadata) {
    void Promise.resolve().then(() => addToGallery('', prompt, messageId, filePath, metadata)).catch(() => {
        try {
            const result = notify('The image was saved to the chat, but its optional Gallery entry could not be saved.');
            if (result && typeof result.then === 'function') Promise.resolve(result).catch(() => {});
        } catch { /* Notification failures cannot change a confirmed chat save. */ }
    });
}
async function rollbackAttachment(rollbackMedia, attachment) {
    if (rollbackMedia) await rollbackMedia(attachment);
    else if (typeof attachment === 'function') await attachment();
}

function abortError() {
    const error = new Error('The operation was aborted.');
    error.name = 'AbortError';
    return error;
}

function throwIfAborted(signal) {
    if (signal?.aborted) throw abortError();
}

export async function attachGeneratedImageSafely({
    target,
    prompt,
    sender,
    focusText = null,
    generate,
    saveImage,
    getCurrentTarget,
    appendMedia,
    saveChat,
    addToGallery,
    notify,
    rollbackMedia,
    rollbackAttachment: rollbackAttachmentOverride,
    sanitizeIterationArtifact,
    signal,
    beginCommit,
}) {
    const persist = async (result, signal) => {
        throwIfAborted(signal);
        if (!result) return { attached: false, stale: false };
        const storedIterationArtifact = result.__cigIterationArtifact
            ? (() => {
                if (typeof sanitizeIterationArtifact !== 'function') throw new Error('Iteration artifact sanitizer is unavailable.');
                return sanitizeIterationArtifact(result.__cigIterationArtifact);
            })()
            : null;
        const galleryMetadata = result.mimeType || storedIterationArtifact ? {
            ...(result.mimeType ? { mimeType: result.mimeType } : {}),
            ...(result.__cigRecoveryId ? { galleryId: result.__cigRecoveryId, chatId: target.chatId } : {}),
            ...(storedIterationArtifact ? { iterationArtifact: storedIterationArtifact } : {}),
        } : undefined;
        beginCommit?.();
        const filePath = await saveImage(result.imageData, { mimeType: result.mimeType });
        const recover = async (reason, notice = STALE_TARGET_TOAST) => {
            const recovery = await addToGallery(result.imageData, prompt, target.messageId, filePath, {
                source: 'message', chatId: target.chatId, messageId: target.messageId, messageFingerprint: target.messageFingerprint,
                attachmentStatus: 'not-attached', reason,
                ...(galleryMetadata || {}),
            });
            if (!recovery) throw new Error('The image file was saved, but its Gallery recovery entry could not be saved.');
            notify(notice);
            return { attached: false, stale: true };
        };
        const validation = getCurrentTarget();
        if (!validation?.safe) {
            return recover(validation?.reason || 'unavailable');
        }

        const attachment = await appendMedia({ result, storedIterationArtifact, filePath, prompt, message: validation.message });
        const saveValidation = getCurrentTarget();
        if (!saveValidation?.safe) {
            await rollbackAttachment(rollbackMedia || rollbackAttachmentOverride, attachment);
            return recover(saveValidation?.reason || 'unavailable');
        }

        let saveResult;
        try {
            saveResult = await saveChat(result);
        } catch (error) {
            await rollbackAttachment(rollbackMedia || rollbackAttachmentOverride, attachment);
            await recover('chat-save-failed', 'The chat could not be saved. Your generated image is available in the gallery.');
            throw error;
        }
        if (saveResult?.saved === false || saveResult?.safe === false) {
            await rollbackAttachment(rollbackMedia || rollbackAttachmentOverride, attachment);
            return recover(saveResult.reason || 'unavailable');
        }
        if (result.__cigRecoveryId) {
            recordOptionalGallery(addToGallery, notify, prompt, target.messageId, filePath, galleryMetadata);
        } else {
            await addToGallery(result.imageData, prompt, target.messageId, filePath, galleryMetadata);
        }
        return { attached: true, stale: false };
    };

    const generated = await generate({
        prompt,
        sender,
        messageId: target.messageId,
        focusText,
        target,
        finalize: async (result, signal) => ({ ...result, __cigFinalized: true, persistence: await persist(result, signal) }),
    });
    if (generated?.__cigFinalized) return generated.persistence?.attached === true;
    return (await persist(generated, signal)).attached;
}

export { STALE_TARGET_TOAST };
