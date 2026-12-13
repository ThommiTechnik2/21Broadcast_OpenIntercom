#!/bin/sh
# Installs the GreenLine Pi client and Stream Deck bridge from an unpacked
# release folder. Run on the Pi: sudo ./install.sh
set -eu
cd "$(dirname "$0")"
install -d /opt/greenline /etc/greenline
install -m 0755 pi deck /opt/greenline/
[ -f /etc/greenline/greenline.env ] || install -m 0644 greenline.env /etc/greenline/greenline.env
install -m 0644 99-streamdeck.rules /etc/udev/rules.d/99-streamdeck.rules
# Run the services as the user who called sudo (Pi OS has no fixed "pi" user).
RUN_AS="${SUDO_USER:-pi}"
for unit in greenline-pi.service greenline-deck.service; do
  sed "s/^User=pi$/User=${RUN_AS}/" "$unit" > "/etc/systemd/system/$unit"
  chmod 0644 "/etc/systemd/system/$unit"
done
usermod -aG plugdev,audio "$RUN_AS"
udevadm control --reload-rules
udevadm trigger
systemctl daemon-reload
systemctl enable greenline-pi.service greenline-deck.service
echo "Installed. Set the server address in /etc/greenline/greenline.env, then:"
echo "  sudo systemctl restart greenline-pi greenline-deck"
