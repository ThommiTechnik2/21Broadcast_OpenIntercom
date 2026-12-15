// GreenLine Antenne - ENTWURF, noch nicht gedruckt.
// Alle mit MESSEN markierten Werte am echten Teil nachmessen.
// part: "body", "lid" oder "all"
part = "all";
$fn = 48;

W = 110;  H = 170;  D = 45;
wall = 2.5;  lid_t = 4;  r = 8;

disp_view = 28.5;  disp_glass = 34;   // MESSEN
disp_y = 120;
led_d = 5.2;                          // LEDs: PoE/Netz, Server, Funk
rj45 = [18, 16];  rj45_x = 30;        // MESSEN
sma_d = 6.6;                          // zwei Durchfuehrungen, eine als Reserve
insert_d = 4.0;  screw_d = 3.4;

post = 9;
posts = [for (x = [-1, 1], y = [0, 1])
    [x * (W / 2 - wall - post / 2), y ? H - wall - post / 2 : wall + post / 2]];
zc = (D - lid_t) / 2;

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
            intersection() {
                rbox(W, H, depth, r);
                for (p = posts) translate([p[0] - post / 2, p[1] - post / 2, 0])
                    cube([post, post, depth]);
            }
        }
        for (p = posts) translate([p[0], p[1], depth - 8]) cylinder(d = insert_d, h = 9);
        translate([-disp_view / 2, disp_y - disp_view / 2, -1]) cube([disp_view, disp_view, wall + 2]);
        translate([-disp_glass / 2, disp_y - disp_glass / 2, 1.2]) cube([disp_glass, disp_glass, wall]);
        for (x = [-15, 0, 15]) translate([x, 90, -1]) cylinder(d = led_d, h = wall + 2);
        // Unten RJ45, oben SMA
        translate([rj45_x - rj45[0] / 2, -1, zc - rj45[1] / 2]) cube([rj45[0], wall + 2, rj45[1]]);
        for (x = [-25, 25]) translate([x, H + 1, zc]) rotate([90, 0, 0]) cylinder(d = sma_d, h = wall + 2);
        // Lueftungsschlitze links und rechts
        for (y = [40 : 8 : 130]) translate([-W / 2 - 1, y, zc - 10]) cube([W + 2, 2.5, 20]);
    }
}

module lid() {           // VESA 75 fuer Wand-, Stativ- und Traversenadapter
    difference() {
        rbox(W, H, lid_t, r);
        for (p = posts) translate([p[0], p[1], -1]) cylinder(d = screw_d, h = lid_t + 2);
        for (x = [-37.5, 37.5], y = [-37.5, 37.5]) translate([x, H / 2 + y, -1])
            cylinder(d = 4.5, h = lid_t + 2);
    }
}

if (part == "body") body();
if (part == "lid") lid();
if (part == "all") { body(); translate([W + 10, 0, 0]) lid(); }
