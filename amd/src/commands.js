// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Moodle is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Moodle.  If not, see <https://www.gnu.org/licenses/>.

/**
 * Commands for the Moodle "tiny_ubicast" plugin.
 *
 * @module      tiny_ubicast
 * @copyright   2025 UbiCast {@link https://www.ubicast.eu}
 * @license     http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
import {getButtonImage} from 'editor_tiny/utils';
import {get_string as getString} from 'core/str';
import {icon, component} from 'tiny_ubicast/common';
import {getUbicastURL, getUseFilter, getCourseId, getDefaultWidth, getDefaultHeight} from 'tiny_ubicast/options';
import UbicastModal from 'tiny_ubicast/modal';

// Valid value for a size field: a number followed by a CSS unit.
// It must stay consistent with \tiny_ubicast\plugininfo::SIZE_REGEX (used for the default size settings).
const SIZE_REGEX = /^\d+(\.\d+)?(px|%|em|rem|vw|vh)$/;

// Inserted media which can be edited with the dialog: the images turned into iframes by the
// "filter_ubicast" filter at render time, and the iframes inserted when the filter is not used.
const MEDIA_IMG_SELECTOR = 'img.atto_ubicast';
const MEDIA_IFRAME_SELECTOR = 'iframe.nudgis-iframe';
const MEDIA_SELECTOR = MEDIA_IMG_SELECTOR + ',' + MEDIA_IFRAME_SELECTOR;

// Class of an image holding the resource ID. The course ID prefix is only found in contents
// inserted with the former Atto plugin (the filter replaces it at render time anyway).
const MEDIA_ID_CLASS_REGEX = /^(?:courseid_\d+_)?mediaid_(.+)$/;

// Resource ID in the URL of an iframe (the URL of the view.php page of this plugin).
const MEDIA_ID_URL_REGEX = /[?&]video=([^&#]*)/;

// Thumbnail (path on the Nudgis site) of an image when no resource has been picked in the selector.
// The title used in this case is the "mediadefaulttitle" string.
const DEFAULT_THUMB = '/static/mediaserver/images/video.svg';

/**
 * Set or clear the invalid state of a form input.
 * @param {HTMLInputElement} input The input.
 * @param {Boolean} invalid Whether the input value is invalid.
 * @param {String} errorId The id of the element containing the error message.
 * @returns {void}
 */
function setInputInvalid(input, invalid, errorId) {
    input.classList.toggle('is-invalid', invalid);
    if (invalid) {
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', errorId);
    } else {
        input.removeAttribute('aria-invalid');
        input.removeAttribute('aria-describedby');
    }
}

/**
 * Get the inserted media currently selected in the editor.
 * @param {tinyMCE} editor
 * @returns {HTMLElement|null} The image or iframe of the media, null if the selection is not a media.
 */
function getSelectedMedia(editor) {
    const node = editor.selection.getNode();
    return node && editor.dom.is(node, MEDIA_SELECTOR) ? node : null;
}

/**
 * Get the inserted media iframe located at a position of the editor content.
 *
 * The media iframes do not receive the pointer events in the editor (see setupMediaIframes()),
 * so they are found from the position of the events.
 * @param {tinyMCE} editor
 * @param {MouseEvent} event A mouse event in the editor content.
 * @returns {HTMLIFrameElement|undefined} The iframe, undefined if there is none at this position.
 */
function getMediaIframeAt(editor, event) {
    return editor.dom.select(MEDIA_IFRAME_SELECTOR).find((iframe) => {
        const rect = iframe.getBoundingClientRect();
        return event.clientX >= rect.left && event.clientX <= rect.right &&
            event.clientY >= rect.top && event.clientY <= rect.bottom;
    });
}

/**
 * Get a size of an inserted media.
 * @param {HTMLElement} node The image or iframe of the media.
 * @param {String} name The size name: "width" or "height".
 * @param {String} defaultValue The value to use if the media has no valid size.
 * @returns {String} The size, with its unit.
 */
function getMediaSize(node, name, defaultValue) {
    const value = node.style[name] || (/^\d+$/.test(node.getAttribute(name)) ? node.getAttribute(name) + 'px' : '');
    return SIZE_REGEX.test(value) ? value : defaultValue;
}

/**
 * Get the resource ID of an inserted media.
 * @param {HTMLElement} node The image or iframe of the media.
 * @returns {String} The resource ID, an empty string if it is not found.
 */
function getMediaId(node) {
    if (node.nodeName === 'IMG') {
        for (const className of node.classList) {
            const match = MEDIA_ID_CLASS_REGEX.exec(className);
            if (match) {
                return match[1];
            }
        }
        return '';
    }
    const match = MEDIA_ID_URL_REGEX.exec(node.getAttribute('src') || '');
    return match ? match[1] : '';
}

/**
 * Get the URL of the page displaying a media in an iframe.
 * @param {tinyMCE} editor
 * @param {String} mediaId The resource ID.
 * @returns {String} The URL.
 */
function getIframeURL(editor, mediaId) {
    return window.M.cfg.wwwroot + '/lib/editor/tiny/plugins/ubicast/view.php' +
        '?course=' + getCourseId(editor) + '&video=' + mediaId;
}

/**
 * Update an inserted media with the values of the dialog.
 *
 * The element is modified in place, so the attributes or styles added by other tools are kept.
 * @param {tinyMCE} editor
 * @param {HTMLElement} node The image or iframe of the media.
 * @param {Object} values The values of the dialog.
 * @returns {void}
 */
function updateMedia(editor, node, values) {
    editor.undoManager.transact(() => {
        if (node.nodeName === 'IMG') {
            // The filter requires the "atto_ubicast" class first, immediately followed by the resource ID class.
            const otherClasses = Array.from(node.classList).filter(
                (className) => className !== 'atto_ubicast' && !MEDIA_ID_CLASS_REGEX.test(className)
            );
            editor.dom.setAttribs(node, {
                'class': ['atto_ubicast', 'mediaid_' + values.mediaId, ...otherClasses].join(' '),
                src: values.thumbURL,
                alt: values.title,
            });
        } else {
            editor.dom.setAttrib(node, 'src', getIframeURL(editor, values.mediaId));
        }
        // Only the sizes of the "style" attribute are used by the filter.
        editor.dom.setAttribs(node, {width: null, height: null});
        editor.dom.setStyles(node, {width: values.width, height: values.height});
    });
    editor.nodeChanged();
}

/**
 * Open the dialog to insert a media, or to edit the media selected in the editor.
 * @param {tinyMCE} editor
 * @returns {void}
 */
async function openDialog(editor) {
    const courseId = getCourseId(editor);
    const useFilter = getUseFilter(editor) === '1';
    const ubicastURL = getUbicastURL(editor);

    // An already inserted media is edited when selected. It keeps its type (image or iframe)
    // even if the "use filter" setting has changed since its insertion.
    const editedMedia = getSelectedMedia(editor);
    const editedMediaId = editedMedia ? getMediaId(editedMedia) : '';

    // The help of the resource ID field is shared with the other UbiCast plugins.
    const [mediaIdLabel, mediaIdHelp, defaultTitle] = await Promise.all([
        getString('mediaid', component),
        getString('form_resource_help', 'mod_ubicast'),
        getString('mediadefaulttitle', component),
    ]);
    const mediaIdHelpAlt = await getString('helpprefix2', 'core', mediaIdLabel);

    const modal = await UbicastModal.create({
        templateContext: {
            elementid: editor.id,
            editing: Boolean(editedMedia),
            mediaid: editedMediaId,
            mediawidth: editedMedia ? getMediaSize(editedMedia, 'width', getDefaultWidth(editor)) : getDefaultWidth(editor),
            mediaheight: editedMedia ? getMediaSize(editedMedia, 'height', getDefaultHeight(editor)) : getDefaultHeight(editor),
            mediaidhelpicon: {
                text: mediaIdHelp,
                alt: mediaIdHelpAlt,
                ltr: document.documentElement.dir !== 'rtl',
            },
        }
    });

    const root = await modal.getRoot()[0];
    const form = root.querySelector('form');
    const mediaThumbInput = form.querySelector('input[name=mediaimg]');
    const mediaTitleInput = form.querySelector('input[name=mediatitle]');

    form.addEventListener('submit', (event) => {
        event.preventDefault();

        // The form can be submitted with the "Enter" key, before the "change" event cleaning
        // the input, so the value is cleaned again here.
        const mediaIdInput = form.querySelector('input[name=mediaid]');
        const mediaId = window.MediaSelector.extractResourceId(mediaIdInput.value);
        // Reject values which are not a resource ID (e.g. a Nudgis page URL based on a slug),
        // also because the value is inserted in HTML. An empty value just closes the dialog.
        const invalidInputs = [];
        const mediaIdInvalid = Boolean(mediaId) && !window.MediaSelector.isValidResourceId(mediaId);
        setInputInvalid(mediaIdInput, mediaIdInvalid, mediaIdInput.id + '_error');
        if (mediaIdInvalid) {
            invalidInputs.push(mediaIdInput);
        }
        // The sizes are inserted in a "style" attribute, so only CSS lengths are accepted.
        const mediaSizeErrorId = editor.id + '_tiny_ubicast_mediasize_error';
        const [mediaWidth, mediaHeight] = ['mediawidth', 'mediaheight'].map((name) => {
            const input = form.querySelector('input[name=' + name + ']');
            const value = input.value.trim();
            input.value = value;
            const invalid = Boolean(mediaId) && !SIZE_REGEX.test(value);
            setInputInvalid(input, invalid, mediaSizeErrorId);
            if (invalid) {
                invalidInputs.push(input);
            }
            return value;
        });
        if (invalidInputs.length) {
            invalidInputs[0].focus();
            return;
        }
        if (!mediaId) {
            modal.destroy();
            return;
        }

        // The thumbnail and title are only set when a resource is picked in the selector. An edited
        // image keeps its own ones if its resource has not been changed.
        let thumbURL;
        let title;
        if (mediaThumbInput.value) {
            thumbURL = ubicastURL + mediaThumbInput.value;
            title = mediaTitleInput.value || defaultTitle;
        } else if (editedMedia && editedMedia.nodeName === 'IMG' && mediaId === editedMediaId) {
            thumbURL = editedMedia.getAttribute('src');
            title = editedMedia.getAttribute('alt') || defaultTitle;
        } else {
            thumbURL = ubicastURL + DEFAULT_THUMB;
            title = defaultTitle;
        }

        if (editedMedia) {
            updateMedia(editor, editedMedia, {mediaId, width: mediaWidth, height: mediaHeight, thumbURL, title});
        } else if (useFilter) {
            editor.insertContent(editor.dom.createHTML('img', {
                'class': 'atto_ubicast mediaid_' + mediaId,
                style: 'display: block; width: ' + mediaWidth + '; height: ' + mediaHeight + ';',
                src: thumbURL,
                alt: title,
            }));
        } else {
            editor.insertContent(editor.dom.createHTML('iframe', {
                'class': 'nudgis-iframe',
                style: 'width: ' + mediaWidth + '; height: ' + mediaHeight + '; background-color: #ddd;',
                src: getIframeURL(editor, mediaId),
                allow: 'autoplay; encrypted-media',
                allowfullscreen: 'allowfullscreen',
            }));
        }
        modal.destroy();
    });
    root.querySelector('.tiny_ubicast_close').addEventListener('click', (event) => {
        event.preventDefault();
        modal.destroy();
    });
    root.querySelector('.tiny_ubicast_insert').addEventListener('click', (event) => {
        event.preventDefault();
        // Do not use dispatchEvent(new Event('submit')): this event is not cancelable and
        // Firefox then also submits the form natively (to the current page URL).
        form.requestSubmit();
    });

    setTimeout(function() {
        // Use setTimeout to wait for MediaSelector loading.
        new window.MediaSelector({
            moodleURL: window.M.cfg.wwwroot + '/mod/ubicast/lti.php?id=' + courseId,
            nudgisURL: ubicastURL,
            filterBySpeaker: true,
            target: editor.id + '_tiny_ubicast_dialog'
        });
        // The media selector sets a default thumbnail and title at initialisation: clear them, so
        // that these inputs are only filled when a resource is picked in the selector.
        mediaThumbInput.value = '';
        mediaTitleInput.value = '';
    }, (window.MediaSelector ? 10 : 2000));
}

/**
 * Make the inserted media iframes selectable with the mouse in the editor.
 *
 * The clicks in an iframe are received by its own document, not by the editor, so the iframes
 * are made transparent to the pointer events (like the TinyMCE "media" plugin does with a shim)
 * and selected from the position of the clicks. The media can therefore not be played in the editor.
 * @param {tinyMCE} editor
 * @returns {void}
 */
function setupMediaIframes(editor) {
    editor.on('init', () => {
        // This style is only added in the editor content, not in the saved text.
        editor.dom.addStyle(MEDIA_IFRAME_SELECTOR + ' { pointer-events: none; }');
    });
    editor.on('click', (event) => {
        const iframe = getMediaIframeAt(editor, event);
        if (iframe) {
            editor.selection.select(iframe);
            editor.nodeChanged();
        }
    });
}


export const getSetup = async() => {
    const [
        tooltipText,
        editTooltipText,
        buttonImage,
    ] = await Promise.all([
        getString('tooltip', component),
        getString('edittooltip', component),
        getButtonImage('icon', component),
    ]);

    return (editor) => {
        editor.ui.registry.addIcon(icon, buttonImage.html);

        // Register the insert media toolbar button.
        // It is shown as toggled on when an inserted media is selected: it then edits this media.
        editor.ui.registry.addToggleButton('ubicast_media', {
            icon: icon,
            tooltip: tooltipText,
            onAction: () => openDialog(editor),
            onSetup: (api) => editor.selection.selectorChangedWithUnbind(MEDIA_SELECTOR, api.setActive).unbind,
        });

        // Register the button of the toolbar shown when an inserted media is selected (by a click on it).
        editor.ui.registry.addButton('ubicast_media_edit', {
            icon: icon,
            tooltip: editTooltipText,
            onAction: () => openDialog(editor),
        });
        editor.ui.registry.addContextToolbar('ubicast_media', {
            predicate: (node) => editor.dom.is(node, MEDIA_SELECTOR),
            items: 'ubicast_media_edit',
            position: 'node',
            scope: 'node',
        });

        setupMediaIframes(editor);

        // A double click on an inserted media also opens the dialog to edit it.
        editor.on('dblclick', (event) => {
            const media = editor.dom.is(event.target, MEDIA_IMG_SELECTOR) ? event.target : getMediaIframeAt(editor, event);
            if (media) {
                editor.selection.select(media);
                openDialog(editor);
            }
        });
    };
};
