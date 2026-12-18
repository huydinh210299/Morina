const { randomUUID } = require("node:crypto");
const { Types } = require("mongoose");

const api = "https://www.googleapis.com/drive/v3/files";
const folderType = "application/vnd.google-apps.folder";
const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "short" });
const pendingFolders = new Map();
let accessToken;
let expiresAt = 0;

const failure = (message, statusCode = 502) => Object.assign(new Error(message), { statusCode });
const fileUrl = (id) => `https://drive.google.com/file/d/${id}/view`;
const fileId = (url) => /^https:\/\/drive\.google\.com\/file\/d\/([\w-]+)\/view$/.exec(url)?.[1];

const getToken = async () => {
  if (accessToken && Date.now() < expiresAt) return accessToken;
  const { GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET, GOOGLE_DRIVE_REFRESH_TOKEN } = process.env;
  if (!GOOGLE_DRIVE_CLIENT_ID || !GOOGLE_DRIVE_CLIENT_SECRET || !GOOGLE_DRIVE_REFRESH_TOKEN) {
    throw failure("Chưa cấu hình kết nối Google Drive.");
  }
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    signal: AbortSignal.timeout(15000),
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: GOOGLE_DRIVE_CLIENT_ID,
      client_secret: GOOGLE_DRIVE_CLIENT_SECRET,
      refresh_token: GOOGLE_DRIVE_REFRESH_TOKEN
    })
  });
  if (!response.ok) throw failure("Không thể xác thực với Google Drive.");
  const data = await response.json();
  accessToken = data.access_token;
  expiresAt = Date.now() + (data.expires_in - 60) * 1000;
  return accessToken;
};

const driveRequest = async (url, options = {}, allowed = []) => {
  try {
    const send = async () => fetch(url, {
      ...options,
      headers: { ...options.headers, Authorization: `Bearer ${await getToken()}` },
      signal: AbortSignal.timeout(45000)
    });
    let response = await send();
    if (response.status === 401) {
      accessToken = undefined;
      response = await send();
    }
    if (response.ok || allowed.includes(response.status)) return response;
  } catch (error) {
    if (error.statusCode) throw error;
  }
  throw failure("Không thể thực hiện thao tác trên Google Drive. Vui lòng kiểm tra kết nối và quyền của thư mục.");
};

const findOrCreateFolder = async (parent, name) => {
  const query = new URLSearchParams({
    q: `'${parent}' in parents and name = '${name}' and mimeType = '${folderType}' and trashed = false`,
    fields: "nextPageToken,files(id)", pageSize: "100", supportsAllDrives: "true", includeItemsFromAllDrives: "true"
  });
  do {
    const list = await (await driveRequest(`${api}?${query}`)).json();
    if (list.files.length) return list.files[0].id;
    if (!list.nextPageToken) break;
    query.set("pageToken", list.nextPageToken);
  } while (true);
  const response = await driveRequest(`${api}?fields=id&supportsAllDrives=true`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, mimeType: folderType, parents: [parent] })
  });
  return (await response.json()).id;
};

const getDateFolder = (createdAt) => {
  const parent = process.env.GOOGLE_DRIVE_FOLDER_ID;
  if (!/^[\w-]+$/.test(parent || "")) throw failure("Chưa cấu hình thư mục lưu ảnh đơn hàng trên Google Drive.");
  const name = dateFormat.format(createdAt);
  const key = `${parent}/${name}`;
  if (!pendingFolders.has(key)) {
    pendingFolders.set(key, findOrCreateFolder(parent, name).finally(() => pendingFolders.delete(key)));
  }
  return pendingFolders.get(key);
};

const imageType = (data) => {
  if (data.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return "image/jpeg";
  if (data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  throw failure("Vui lòng chọn ảnh JPEG, PNG hoặc WebP hợp lệ.", 400);
};

const remove = async (url) => {
  const id = fileId(url);
  if (!id) throw failure("Liên kết ảnh không hợp lệ.", 400);
  await driveRequest(`${api}/${id}?supportsAllDrives=true`, { method: "DELETE" }, [404]);
};

// Reserve Drive IDs before uploading so even a lost upload response can be cleaned up.
const withUploads = async (files, createdAt, save) => {
  if (!files?.length) return save([]);
  const types = files.map((file) => imageType(file.buffer));
  const folder = await getDateFolder(createdAt);
  const { ids } = await (await driveRequest(`${api}/generateIds?count=${files.length}&space=drive`)).json();
  const urls = [];
  try {
    for (const [index, file] of files.entries()) {
      const boundary = randomUUID();
      const metadata = { id: ids[index], name: new Types.ObjectId().toHexString(), parents: [folder] };
      urls.push(fileUrl(metadata.id));
      await driveRequest("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true", {
        method: "POST",
        headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
        body: Buffer.concat([
          Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${types[index]}\r\n\r\n`),
          file.buffer,
          Buffer.from(`\r\n--${boundary}--\r\n`)
        ])
      });
    }
    return await save(urls);
  } catch (error) {
    for (const url of urls) {
      try {
        await remove(url);
      } catch (cleanupError) {
        console.error("Không thể thu hồi ảnh đơn hàng trên Drive", fileId(url), cleanupError.message);
      }
    }
    throw error;
  }
};

const read = async (url) => {
  const response = await driveRequest(`${api}/${fileId(url)}?alt=media&supportsAllDrives=true`);
  const data = Buffer.from(await response.arrayBuffer());
  return { data, type: imageType(data) };
};

module.exports = { withUploads, remove, read };
