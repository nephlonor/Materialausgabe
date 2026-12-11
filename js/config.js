// Bei Build durch GitHub Actions wird __MA_TOKEN__ aus dem Repository-Secret MA_GITHUB_TOKEN ersetzt.
const APP_CONFIG = {
  token: "__MA_TOKEN__",
  // SHA-256 des Admin-Schlüssels im Admin-QR-Code (wird von tools/make_qr_pdf.py --new-admin-key gesetzt)
  adminKeyHash: "a786d61865c58dad1cf9f4fe0ac6c222bdb4aba7f77c3af2376444cad9df247a",
};
