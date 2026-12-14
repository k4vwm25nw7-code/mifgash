// Dynamic config: WEB_BASE_PATH overrides experiments.baseUrl ("" = served at root, e.g. Netlify).
// Default stays app.json's "/mifgash" (GitHub Pages).
module.exports = ({ config }) => {
  if (process.env.WEB_BASE_PATH !== undefined) {
    config.experiments = { ...config.experiments, baseUrl: process.env.WEB_BASE_PATH };
  }
  return config;
};
