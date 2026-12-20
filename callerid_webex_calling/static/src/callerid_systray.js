/** @odoo-module **/
// Copyright (c) 2026 Mentor GmbH, Am Hoppenhof 30a, 33104 Paderborn
// Caller ID - https://caller-id.app
// Published under the GNU Lesser General Public License v3.
//
// The phone icon in the top bar: connect, see the state, disconnect.

import { Component, useState, useExternalListener, useRef } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";
import { tx } from "./callerid_texte";

export class CallerIdSystray extends Component {
    static template = "callerid_webex_calling.Systray";
    static props = {};

    setup() {
        this.tx = tx;
        this.dienst = useService("callerid_webex_calling");
        this.state = useState(this.dienst.state);
        this.ui = useState({ offen: false });
        this.wurzel = useRef("wurzel");
        useExternalListener(window, "click", (ev) => {
            if (this.ui.offen && this.wurzel.el && !this.wurzel.el.contains(ev.target)) {
                this.ui.offen = false;
            }
        }, { capture: true });
    }

    umschalten() {
        this.ui.offen = !this.ui.offen;
    }

    verbinden() {
        this.ui.offen = false;
        this.dienst.verbinden();
    }

    trennen() {
        this.ui.offen = false;
        this.dienst.trennen();
    }
}

registry.category("systray").add("callerid_webex_calling.Systray", { Component: CallerIdSystray }, { sequence: 30 });
