// GreenLine Beltpack - ENTWURF, noch nicht gedruckt.
// Alle mit MESSEN markierten Werte am echten Teil nachmessen.
// part: "body", "lid", "plate_xlr", "plate_lemo" oder "all"
part = "all";
$fn = 48;

// Aussenmasse (mm)
W = 84;  H = 150;  D = 48;
wall = 2.5;  lid_t = 3;  r = 6;
gap = 0.3;               // Spiel, je nach Drucker

// Display 1,54" ST7789
disp_view = 28.5;        // MESSEN: sichtbare Flaeche + Rand
disp_glass = 34;         // MESSEN: Schutzscheibe, von innen eingelegt
disp_y = 122;

// Tasten (Mitte x, y). Die Front liegt auf dem Druckbett (z = 0):
// von vorne gesehen ist +x LINKS.
btn_d = 12.2;            // MESSEN
ptt_d = 19.3;            // MESSEN
buttons = [[22, 88], [-22, 88], [22, 66], [-22, 66], [-24, 32]]; // A B C D Reply
ptt = [12, 32];

// Oberseite
pot_d = 7.2;             // MESSEN
switch_d = 12.2;         // MESSEN
usb = [10, 4.5];         // MESSEN

// Headset-Platte (Unterseite, wechselbar)
plate = [42, 40, 3];  plate_open = 28;  plate_sx = 17.5;  plate_sy = 16.5;
lemo_d = 9.2;            // MESSEN
insert_d = 4.0;  screw_d = 3.4;   // M3-Einschmelzgewinde / M3-Schraube

post = 9;
posts = [for (x = [-1, 1], y = [0, 1])
    [x * (W / 2 - wall - post / 2), y ? H - wall - post / 2 : wall + post / 2]];
zc = (D - lid_t) / 2;    // Mitte der Seitenwaende in der Tiefe

module rbox(w, h, d, rad) {
    linear_extrude(d) translate([0, h / 2]) offset(rad)
        square([w - 2 * rad, h - 2 * rad], center = true);
}

module body() {
    depth = D - lid_t;
    difference() {
        union() {
            difference() {
                rbox(W, H, depth, r);
                translate([0, wall, wall]) rbox(W - 2 * wall, H - 2 * wall, depth, r - wall);
            }
            // Schraubdome, mit der Aussenform beschnitten
            intersection() {
                rbox(W, H, depth, r);
                for (p = posts) translate([p[0] - post / 2, p[1] - post / 2, 0])
                    cube([post, post, depth]);
            }
        }
        for (p = posts) translate([p[0], p[1], depth - 8]) cylinder(d = insert_d, h = 9);
        // Display-Fenster mit Tasche fuer die Scheibe
        translate([-disp_view / 2, disp_y - disp_view / 2, -1]) cube([disp_view, disp_view, wall + 2]);
        translate([-disp_glass / 2, disp_y - disp_glass / 2, 1.2]) cube([disp_glass, disp_glass, wall]);
        for (b = buttons) translate([b[0], b[1], -1]) cylinder(d = btn_d, h = wall + 2);
        translate([ptt[0], ptt[1], -1]) cylinder(d = ptt_d, h = wall + 2);
        // Oben: Poti, Schalter, USB-C
        translate([-22, H + 1, zc]) rotate([90, 0, 0]) cylinder(d = pot_d, h = wall + 2);
        translate([22, H + 1, zc]) rotate([90, 0, 0]) cylinder(d = switch_d, h = wall + 2);
        translate([-usb[0] / 2, H - wall - 1, zc - usb[1] / 2]) cube([usb[0], wall + 2, usb[1]]);
        // Unten: Oeffnung und Schraubloecher fuer die Headset-Platte
        translate([-plate_open / 2, -1, zc - plate_open / 2]) cube([plate_open, wall + 2, plate_open]);
        for (x = [-1, 1], z = [-1, 1])
            translate([x * plate_sx, wall + 1, zc + z * plate_sy]) rotate([90, 0, 0])
                cylinder(d = screw_d, h = wall + 2);
    }
}

module lid() {
    difference() {
        union() {
            rbox(W, H, lid_t, r);
            // Zentrierrahmen, an den Schraubdomen ausgespart
            difference() {
                translate([0, wall + gap, lid_t - 0.01])
                    rbox(W - 2 * (wall + gap), H - 2 * (wall + gap), 2.5, r - wall);
                translate([0, wall + gap + 2, 0])
                    rbox(W - 2 * (wall + gap + 2), H - 2 * (wall + gap + 2), 9, 1.5);
                for (p = posts) translate([p[0] - post / 2 - 1, p[1] - post / 2 - 1, lid_t])
                    cube([post + 2, post + 2, 9]);
            }
        }
        for (p = posts) translate([p[0], p[1], -1]) cylinder(d = screw_d, h = lid_t + 2);
        for (y = [95, 115]) translate([0, y, -1]) cylinder(d = screw_d, h = lid_t + 2); // Guertelclip, MESSEN
    }
}

module plate_base() {
    difference() {
        translate([-plate[0] / 2, -plate[1] / 2, 0]) cube(plate);
        for (x = [-1, 1], y = [-1, 1]) translate([x * plate_sx, y * plate_sy, -1])
            cylinder(d = screw_d, h = plate[2] + 2);
    }
}
module plate_xlr() {     // D-Norm-Einbaubuchse
    difference() {
        plate_base();
        translate([0, 0, -1]) cylinder(d = 24, h = 9);
        for (s = [-1, 1]) translate([s * 9.5, s * 12, -1]) cylinder(d = 3.2, h = 9);
    }
}
module plate_lemo() {
    difference() { plate_base(); translate([0, 0, -1]) cylinder(d = lemo_d, h = 9); }
}

if (part == "body") body();
if (part == "lid") lid();
if (part == "plate_xlr") plate_xlr();
if (part == "plate_lemo") plate_lemo();
if (part == "all") {
    body();
    translate([W + 10, 0, 0]) lid();
    translate([2 * W + 5, 25, 0]) plate_xlr();
    translate([2 * W + 5, 75, 0]) plate_lemo();
}
