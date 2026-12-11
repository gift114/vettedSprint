const config = require('../config/env');
const { getStorageClient } = require('../config/storage');

const allowedFolders = new Set(['submissions', 'reports', 'attachments']);

async function uploadPrivateFile({ file, fileName, folder = 'submissions' }) {
  if (!file || typeof fileName !== 'string' || !fileName.trim()) {
    throw new TypeError('File and fileName are required');
  }

  if (!allowedFolders.has(folder)) {
    throw new TypeError('Invalid storage folder');
  }

  const client = getStorageClient();

  const result = await client.files.upload({
    file,
    fileName,
    folder: `${config.imagekit.folder}/${folder}`,
    isPrivateFile: true,
    useUniqueFileName: true,
  });

  return {
    fileId: result.fileId,
    fileName: result.name,
    filePath: result.filePath,
    size: result.size,
  };
}

async function getFileMetadata(fileId) {
  if (!fileId) {
    throw new TypeError('File ID is required');
  }

  return getStorageClient().files.get(fileId);
}

function generateSignedUrl(filePath, expiresIn = 300) {
  if (
    typeof filePath !== 'string' ||
    !filePath.startsWith(`${config.imagekit.folder}/`) ||
    /[?#%\\]/.test(filePath) ||
    filePath.split('/').some((part) => part === '..' || part === '.')
  ) {
    throw new TypeError('Invalid storage file path');
  }

  if (!Number.isInteger(expiresIn) || expiresIn < 1 || expiresIn > 300) {
    throw new TypeError('URL expiration must be 1 to 300 seconds');
  }

  return getStorageClient().helper.buildSrc({
    urlEndpoint: config.imagekit.urlEndpoint,
    src: filePath,
    signed: true,
    expiresIn,
  });
}

async function deleteFile(fileId) {
  if (!fileId) {
    throw new TypeError('File ID is required');
  }

  await getStorageClient().files.delete(fileId);
}

module.exports = {
  uploadPrivateFile,
  getFileMetadata,
  generateSignedUrl,
  deleteFile,
};
