// On a developer's machine, the website and the API share one address, like online: the
// session cookie never goes to another one.
export default {
  '/api': { target: `http://127.0.0.1:${process.env.API_PORT ?? 3000}` },
};
