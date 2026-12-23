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
 * Add a correction on the current selection.
 * @param {tinyMCE} editor
 * @returns {void}
 */
async function insertMedia(editor) {
    const courseId = getCourseId(editor);
    const useFilter = getUseFilter(editor) === '1';
    const ubicastURL = getUbicastURL(editor);

    // The help of the resource ID field is shared with the other UbiCast plugins.
    const [mediaIdLabel, mediaIdHelp] = await Promise.all([
        getString('mediaid', component),
        getString('form_resource_help', 'mod_ubicast'),
    ]);
    const mediaIdHelpAlt = await getString('helpprefix2', 'core', mediaIdLabel);

    const modal = await UbicastModal.create({
        templateContext: {
            elementid: editor.id,
            mediawidth: getDefaultWidth(editor),
            mediaheight: getDefaultHeight(editor),
            mediaidhelpicon: {
                text: mediaIdHelp,
                alt: mediaIdHelpAlt,
                ltr: document.documentElement.dir !== 'rtl',
            },
        }
    });

    const root = await modal.getRoot()[0];
    const form = root.querySelector('form');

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
        const mediaThumb = form.querySelector('input[name=mediaimg]').value || '/static/mediaserver/images/video.svg';
        const mediaTitle = form.querySelector('input[name=mediatitle]').value || 'Nudgis content';

        let html;
        if (mediaId) {
            if (useFilter) {
                html = '<img class="atto_ubicast mediaid_' + mediaId + '" ' +
                    'style="display: block; width: ' + mediaWidth + '; height: ' + mediaHeight + ';" ' +
                    'src="' + ubicastURL + mediaThumb + '" alt="' + mediaTitle.replace('"', "''") + '"/>';
            } else {
                html = '<iframe class="nudgis-iframe" ' +
                    'style="width:' + mediaWidth + '; height: ' + mediaHeight + '; background-color: #ddd;" ' +
                    'src="' + window.M.cfg.wwwroot + '/lib/editor/tiny/plugins/ubicast/view.php' +
                    '?course=' + courseId + ' &video=' + mediaId + '" ' +
                    'allow="autoplay; encrypted-media" allowfullscreen="allowfullscreen">' +
                    '</iframe>';
            }
        }

        if (html) {
            editor.insertContent(html);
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
    }, (window.MediaSelector ? 10 : 2000));
}


export const getSetup = async() => {
    const [
        tooltipText,
        buttonImage,
    ] = await Promise.all([
        getString('tooltip', component),
        getButtonImage('icon', component),
    ]);

    return (editor) => {
        editor.ui.registry.addIcon(icon, buttonImage.html);

        // Register the insert media Toolbar Button.
        editor.ui.registry.addButton('ubicast_media', {
            icon: icon,
            tooltip: tooltipText,
            onAction: () => insertMedia(editor)
        });
    };
};
