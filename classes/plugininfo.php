<?php
// This file is part of Moodle - http://moodle.org/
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
// along with Moodle.  If not, see <http://www.gnu.org/licenses/>.

namespace tiny_ubicast;

use context;
use editor_tiny\plugin;
use editor_tiny\plugin_with_configuration;

/**
 * Plugin information.
 *
 * @package     tiny_ubicast
 * @copyright   2025 UbiCast {@link https://www.ubicast.eu}
 * @author      Nicolas Alexandropoulos <nicolas.alexandropoulos@unil.ch>
 * @license     https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class plugininfo extends plugin implements plugin_with_configuration {
    /** @var string Default width of the inserted contents, used if not configured. */
    const DEFAULT_WIDTH = '100%';

    /** @var string Default height of the inserted contents, used if not configured. */
    const DEFAULT_HEIGHT = '300px';

    /** @var string Regex used to validate a size setting (a number followed by a CSS unit). */
    const SIZE_REGEX = '/^\d+(\.\d+)?(px|%|em|rem|vw|vh)$/';

    /**
     * Determine if the plugin should be enabled by checking the context.
     *
     * @param context $context The context that the editor is used within
     * @param array $options The options passed in when requesting the editor
     * @param array $fpoptions The filepicker options passed in when requesting the editor
     * @param editor $editor The editor instance in which the plugin is initialised
     * @return bool
     */
    public static function is_enabled(
        context $context,
        array $options,
        array $fpoptions,
        ?\editor_tiny\editor $editor = null
    ): bool {
        return $context->get_course_context(false) !== false;
    }

    /**
     * Get the configuration to use for the plugin.
     *
     * @param context $context The context that the editor is used within
     * @param array $options The options passed in when requesting the editor
     * @param array $fpoptions The filepicker options passed in when requesting the editor
     * @param editor|null $editor The editor instance in which the plugin is initialised
     * @return array
     */
    public static function get_plugin_configuration_for_context(
        context $context,
        array $options,
        array $fpoptions,
        ?\editor_tiny\editor $editor = null
    ): array {
        return [
            // Your values go here.
            // These will be mapped to a namespaced EditorOption in Tiny.
            'use_filter' => get_config('tiny_ubicast', 'use_filter'),
            'default_width' => get_config('tiny_ubicast', 'default_width') ?: self::DEFAULT_WIDTH,
            'default_height' => get_config('tiny_ubicast', 'default_height') ?: self::DEFAULT_HEIGHT,
            'ubicast_url' => trim(get_config('ubicast', 'ubicast_url'), '/'),
            'course_id' => (int) $context->get_course_context()->instanceid,
        ];
    }
}
