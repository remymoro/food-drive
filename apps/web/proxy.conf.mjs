const { API_HOST = '127.0.0.1', API_PORT = '3000' } = process.env;

// On a developer's machine, the website and the API share one address, like online: the
// session cookie never goes to another one.
export default {
  '/api': { target: `http://${API_HOST}:${API_PORT}` },
};
