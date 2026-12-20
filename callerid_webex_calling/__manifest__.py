# -*- coding: utf-8 -*-
# Copyright (c) 2026 Mentor GmbH, Am Hoppenhof 30a, 33104 Paderborn
# Caller ID - https://caller-id.app
#
# Published under the GNU Lesser General Public License v3.
# See LICENSE in the repository root.
{
    "name": "Webex Calling for Odoo",
    "summary": "Connect Odoo with the Webex Calling cloud phone system: "
               "see who is calling, click to call, log every call in the CRM - "
               "plus WhatsApp Business in Odoo Discuss.",
    "description": """
Webex Calling for Odoo
======================

Connects Odoo with the Cisco Webex Calling cloud phone system through
Caller ID (https://caller-id.app).

* Caller window in every Odoo view the moment Webex rings: contact,
  company, open opportunities and quotations.
* Unknown number: create the contact or the opportunity in one click,
  the number is already filled in.
* Every phone number in Odoo dials through the Webex app.
* WhatsApp in Odoo Discuss (with the Caller ID chat): read, reply, send
  templates and files, notes for the team, take over and hand over -
  the same rights as in Caller ID, no second login.
* Works on Odoo Community and Enterprise, on Odoo Online, Odoo.sh and
  on-premise: the module contains no Python code.

Odoo only learns number, direction and state of the user's own calls.
The contact is looked up in Odoo's own data. WhatsApp messages stay in
Caller ID; Odoo shows only what Caller ID allows the user to see.
""",
    "author": "Caller ID",
    "website": "https://caller-id.app",
    "support": "vertrieb@haus-it.de",
    "images": ["static/description/banner.png"],
    "license": "LGPL-3",
    "category": "Productivity/Telephony",
    "version": "19.0.1.3.3",
    "depends": ["web", "contacts", "mail"],
    "assets": {
        "web.assets_backend": [
            "callerid_webex_calling/static/src/callerid_texte.js",
            "callerid_webex_calling/static/src/callerid_service.js",
            "callerid_webex_calling/static/src/callerid_popup.js",
            "callerid_webex_calling/static/src/callerid_popup.xml",
            "callerid_webex_calling/static/src/callerid_systray.js",
            "callerid_webex_calling/static/src/callerid_systray.xml",
            "callerid_webex_calling/static/src/callerid_whatsapp.js",
            "callerid_webex_calling/static/src/callerid_wa_ui.js",
            "callerid_webex_calling/static/src/callerid_wa.xml",
            "callerid_webex_calling/static/src/callerid.css",
        ],
    },
    "installable": True,
    "application": True,
}
