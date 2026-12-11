const ImageKit = require('@imagekit/nodejs');
const config = require('./env');

let client;

function getStorageClient() {
  if (!config.imagekit.privateKey) {
    throw new Error('ImageKit private key is not configured');
  }

  if (!client) {
    client = new ImageKit({
      privateKey: config.imagekit.privateKey,
    });
  }

  return client;
}

module.exports = {
  getStorageClient,
};
