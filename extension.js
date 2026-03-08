// extension.js

import St from 'gi://St';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

export default class DockerPanelExtension extends Extension {

    enable() {
        this._indicator = new PanelMenu.Button(0.0, 'docker-panel', false);

        // New simplified version:
        this._label = new St.Label({
            text: '🐳 …',  // will be updated with running/total
            y_align: Clutter.ActorAlign.CENTER,
        });

        this._indicator.add_child(this._label);
        Main.panel.addToStatusArea('docker-panel', this._indicator, 0, 'right')

        // Update every 8 seconds
        this._updateDocker();
        this._timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 8, () => {
            this._updateDocker();
            return GLib.SOURCE_CONTINUE;
        });
    }

_updateDocker() {
    try {
        let [okAll, outAll] = GLib.spawn_command_line_sync('docker ps -a --format "{{.ID}} {{.Names}} {{.Status}}"');
        let allContainers = outAll.toString().trim().split('\n').filter(l => l.length > 0);

        let [okRun, outRun] = GLib.spawn_command_line_sync('docker ps --format "{{.ID}}"');
        let runningIds = outRun.toString().trim().split('\n').filter(l => l.length > 0);

        let totalCount = allContainers.length;
        let runningCount = runningIds.length;

        // Update panel label
        this._label.text = `🐳 ${runningCount}/${totalCount}`;

        // Rebuild menu
        this._indicator.menu.removeAll();

        allContainers.forEach(c => {
            let parts = c.split(' ');
            let id = parts[0];
            let name = parts[1];
            let statusText = parts.slice(2).join(' ');

            // Determine status color
            let color = statusText.startsWith('Up') ? '🟢' :
                        statusText.startsWith('Exited') ? '🔴' : '🟡';

            let item = new PopupMenu.PopupMenuItem(`${color} ${name} (${statusText})`);

            let btnBox = new St.BoxLayout({ style_class: 'docker-menu-buttons', vertical: false });

            let startStopBtn = new St.Button({ label: statusText.startsWith('Up') ? '⏹️' : '▶️', style_class: 'docker-button' });
            startStopBtn.connect('clicked', () => {
                let cmd = statusText.startsWith('Up') ? `docker stop ${id}` : `docker start ${id}`;
                GLib.spawn_command_line_async(cmd);
                this._updateDocker();
            });
            btnBox.add_child(startStopBtn);

            let restartBtn = new St.Button({ label: '🔁', style_class: 'docker-button' });
            restartBtn.connect('clicked', () => {
                GLib.spawn_command_line_async(`docker restart ${id}`);
                this._updateDocker();
            });
            btnBox.add_child(restartBtn);

            item.add_child(btnBox);
            this._indicator.menu.addMenuItem(item);
        });

    } catch (e) {
        logError(e, '[DockerPanel] Docker update failed');
        this._label.text = '🐳 error';
        this._indicator.menu.removeAll();
    }
}

    disable() {
        if (this._timeoutId) {
            GLib.source_remove(this._timeoutId);
            this._timeoutId = null;
        }

        if (this._indicator) {
            this._indicator.destroy();
            this._indicator = null;
        }

        this._label = null;
        this._dot = null;
    }
}
