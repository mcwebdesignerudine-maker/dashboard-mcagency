// node_modules/@netlify/runtime-utils/dist/main.js
var getString = (input) => typeof input === "string" ? input : JSON.stringify(input);
var base64Decode = globalThis.Buffer ? (input) => Buffer.from(input, "base64").toString() : (input) => atob(input);
var base64Encode = globalThis.Buffer ? (input) => Buffer.from(getString(input)).toString("base64") : (input) => btoa(getString(input));
var UNIT_TO_MS = { ms: 1, s: 1e3, m: 60 * 1e3, h: 60 * 60 * 1e3, d: 24 * 60 * 60 * 1e3 };
var getEnvironment = () => {
  const { Deno, Netlify, process: process2 } = globalThis;
  return Netlify?.env ?? Deno?.env ?? {
    delete: (key) => delete process2?.env[key],
    get: (key) => process2?.env[key],
    has: (key) => Boolean(process2?.env[key]),
    set: (key, value) => {
      if (process2?.env) {
        process2.env[key] = value;
      }
    },
    toObject: () => process2?.env ?? {}
  };
};

// node_modules/@netlify/otel/dist/main.js
var GET_TRACER = "__netlify__getTracer";
var getTracer = (name, version) => {
  return globalThis[GET_TRACER]?.(name, version);
};
function withActiveSpan(tracer, name, optionsOrFn, contextOrFn, fn) {
  const func = typeof contextOrFn === "function" ? contextOrFn : typeof optionsOrFn === "function" ? optionsOrFn : fn;
  if (!func) {
    throw new Error("function to execute with active span is missing");
  }
  if (!tracer) {
    return func();
  }
  return tracer.withActiveSpan(name, optionsOrFn, contextOrFn, func);
}

// node_modules/@netlify/blobs/dist/chunk-SQCJ2S3G.js
var getEnvironmentContext = () => {
  const context = globalThis.netlifyBlobsContext || getEnvironment().get("NETLIFY_BLOBS_CONTEXT");
  if (typeof context !== "string" || !context) {
    return {};
  }
  const data = base64Decode(context);
  try {
    return JSON.parse(data);
  } catch {
  }
  return {};
};
var MissingBlobsEnvironmentError = class extends Error {
  constructor(requiredProperties) {
    super(
      `The environment has not been configured to use Netlify Blobs. To use it manually, supply the following properties when creating a store: ${requiredProperties.join(
        ", "
      )}`
    );
    this.name = "MissingBlobsEnvironmentError";
  }
};
var BASE64_PREFIX = "b64;";
var METADATA_HEADER_INTERNAL = "x-amz-meta-user";
var METADATA_HEADER_EXTERNAL = "netlify-blobs-metadata";
var METADATA_MAX_SIZE = 2 * 1024;
var encodeMetadata = (metadata) => {
  if (!metadata) {
    return null;
  }
  const encodedObject = base64Encode(JSON.stringify(metadata));
  const payload = `b64;${encodedObject}`;
  if (METADATA_HEADER_EXTERNAL.length + payload.length > METADATA_MAX_SIZE) {
    throw new Error("Metadata object exceeds the maximum size");
  }
  return payload;
};
var decodeMetadata = (header) => {
  if (!header?.startsWith(BASE64_PREFIX)) {
    return {};
  }
  const encodedData = header.slice(BASE64_PREFIX.length);
  const decodedData = base64Decode(encodedData);
  const metadata = JSON.parse(decodedData);
  return metadata;
};
var getMetadataFromResponse = (response) => {
  if (!response.headers) {
    return {};
  }
  const value = response.headers.get(METADATA_HEADER_EXTERNAL) || response.headers.get(METADATA_HEADER_INTERNAL);
  try {
    return decodeMetadata(value);
  } catch {
    throw new Error(
      "An internal error occurred while trying to retrieve the metadata for an entry. Please try updating to the latest version of the Netlify Blobs client."
    );
  }
};
var NF_ERROR = "x-nf-error";
var NF_REQUEST_ID = "x-nf-request-id";
var DEPLOY_STORE_PREFIX = "deploy:";
var SITE_STORE_PREFIX = "site:";
var isDeniedWrite = (res, { method, storeName }) => (res.status === 401 || res.status === 403) && (method === "put" || method === "delete") && storeName !== void 0 && !storeName.startsWith(DEPLOY_STORE_PREFIX);
var blobsErrorMessage = (res, context, responseBody) => {
  let details = res.headers.get(NF_ERROR) || `${res.status} status code`;
  if (res.headers.has(NF_REQUEST_ID)) {
    details += `, ID: ${res.headers.get(NF_REQUEST_ID)}`;
  }
  if (isDeniedWrite(res, context)) {
    const storeName = context.storeName?.startsWith(SITE_STORE_PREFIX) ? context.storeName.slice(SITE_STORE_PREFIX.length) : context.storeName;
    const summary = `Netlify Blobs could not write to store '${storeName}' (${details}).`;
    if (context.edgeAccess) {
      return summary;
    }
    return `${summary} Builds and build plugins can only write to deploy-specific stores: use 'getDeployStore' instead of 'getStore', or pass a 'token' with write access to the store. If this code is not running in a build, check that the token and site ID are valid. See https://docs.netlify.com/build/data-and-storage/netlify-blobs/#deploy-specific-stores`;
  }
  let message = `Netlify Blobs has generated an internal error (${details})`;
  if (!res.headers.get(NF_ERROR) && responseBody) {
    message += `: ${responseBody}`;
  }
  return message;
};
var BlobsInternalError = class extends Error {
  constructor(res, context = {}, responseBody) {
    super(blobsErrorMessage(res, context, responseBody));
    this.name = "BlobsInternalError";
    this.status = res.status;
    this.responseBody = responseBody;
  }
};
var createBlobsInternalError = async (res, context = {}) => {
  const responseBody = await res.clone().text().catch(() => void 0);
  return new BlobsInternalError(res, context, responseBody);
};
var discardBody = async (res) => {
  await res.body?.cancel().catch(() => {
  });
};
var collectIterator = async (iterator) => {
  const result = [];
  for await (const item of iterator) {
    result.push(item);
  }
  return result;
};
function withSpan(span, name, fn) {
  if (span) return fn(span);
  return withActiveSpan(getTracer(), name, (span2) => {
    return fn(span2);
  });
}
var BlobsConsistencyError = class extends Error {
  constructor() {
    super(
      `Netlify Blobs has failed to perform a read using strong consistency because the environment has not been configured with a 'uncachedEdgeURL' property`
    );
    this.name = "BlobsConsistencyError";
  }
};
var REGION_AUTO = "auto";
var regions = {
  "us-east-1": true,
  "us-east-2": true,
  "eu-central-1": true,
  "ap-southeast-1": true,
  "ap-southeast-2": true
};
var isValidRegion = (input) => Object.keys(regions).includes(input);
var InvalidBlobsRegionError = class extends Error {
  constructor(region) {
    super(
      `${region} is not a supported Netlify Blobs region. Supported values are: ${Object.keys(regions).join(", ")}.`
    );
    this.name = "InvalidBlobsRegionError";
  }
};
var DEFAULT_RETRY_DELAY = getEnvironment().get("NODE_ENV") === "test" ? 1 : 5e3;
var MIN_RETRY_DELAY = 1e3;
var MAX_RETRY = 5;
var RATE_LIMIT_HEADER = "X-RateLimit-Reset";
var fetchAndRetry = async (fetch, url, options, attemptsLeft = MAX_RETRY, getRetryUrl) => {
  try {
    const res = await fetch(url, options);
    const isRetryable = res.status === 429 || res.status >= 500 || getRetryUrl !== void 0 && res.status === 403;
    if (attemptsLeft > 0 && isRetryable) {
      await discardBody(res);
      const delay = getDelay(res.headers.get(RATE_LIMIT_HEADER));
      await sleep(delay);
      const retryUrl = getRetryUrl ? await getRetryUrl() : url;
      return fetchAndRetry(fetch, retryUrl, options, attemptsLeft - 1, getRetryUrl);
    }
    return res;
  } catch (error) {
    if (attemptsLeft === 0) {
      throw error;
    }
    const delay = getDelay();
    await sleep(delay);
    const retryUrl = getRetryUrl ? await getRetryUrl() : url;
    return fetchAndRetry(fetch, retryUrl, options, attemptsLeft - 1, getRetryUrl);
  }
};
var getDelay = (rateLimitReset) => {
  if (!rateLimitReset) {
    return DEFAULT_RETRY_DELAY;
  }
  return Math.max(Number(rateLimitReset) * 1e3 - Date.now(), MIN_RETRY_DELAY);
};
var sleep = (ms) => new Promise((resolve) => {
  setTimeout(resolve, ms);
});
var SIGNED_URL_ACCEPT_HEADER = "application/json;type=signed-url";
var Client = class {
  /**
   * Whether requests reach Blobs through the edge rather than the API. Only
   * runtime environments are given an edge URL.
   */
  get edgeAccess() {
    return this.edgeURL !== void 0;
  }
  constructor({ apiURL, consistency, edgeURL, fetch, region, siteID, token, uncachedEdgeURL }) {
    this.apiURL = apiURL;
    this.consistency = consistency ?? "eventual";
    this.edgeURL = edgeURL;
    this.fetch = fetch ?? globalThis.fetch;
    this.region = region;
    this.siteID = siteID;
    this.token = token;
    this.uncachedEdgeURL = uncachedEdgeURL;
    if (!this.fetch) {
      throw new Error(
        "Netlify Blobs could not find a `fetch` client in the global scope. You can either update your runtime to a version that includes `fetch` (like Node.js 18.0.0 or above), or you can supply your own implementation using the `fetch` property."
      );
    }
  }
  async getFinalRequest({
    consistency: opConsistency,
    key,
    metadata,
    method,
    parameters = {},
    storeName
  }) {
    const encodedMetadata = encodeMetadata(metadata);
    const consistency = opConsistency ?? this.consistency;
    let urlPath = `/${this.siteID}`;
    if (storeName) {
      urlPath += `/${storeName}`;
    }
    if (key) {
      urlPath += `/${key}`;
    }
    if (this.edgeURL) {
      if (consistency === "strong" && !this.uncachedEdgeURL) {
        throw new BlobsConsistencyError();
      }
      const headers = {
        authorization: `Bearer ${this.token}`
      };
      if (encodedMetadata) {
        headers[METADATA_HEADER_INTERNAL] = encodedMetadata;
      }
      if (this.region) {
        urlPath = `/region:${this.region}${urlPath}`;
      }
      const url2 = new URL(urlPath, consistency === "strong" ? this.uncachedEdgeURL : this.edgeURL);
      for (const key2 in parameters) {
        url2.searchParams.set(key2, parameters[key2]);
      }
      return {
        headers,
        url: url2.toString()
      };
    }
    const apiHeaders = { authorization: `Bearer ${this.token}` };
    const url = new URL(`/api/v1/blobs${urlPath}`, this.apiURL ?? "https://api.netlify.com");
    for (const key2 in parameters) {
      url.searchParams.set(key2, parameters[key2]);
    }
    if (this.region) {
      url.searchParams.set("region", this.region);
    }
    if (storeName === void 0 || key === void 0) {
      return {
        headers: apiHeaders,
        url: url.toString()
      };
    }
    if (encodedMetadata) {
      apiHeaders[METADATA_HEADER_EXTERNAL] = encodedMetadata;
    }
    if (method === "head" || method === "delete") {
      return {
        headers: apiHeaders,
        url: url.toString()
      };
    }
    const res = await this.fetch(url.toString(), {
      headers: { ...apiHeaders, accept: SIGNED_URL_ACCEPT_HEADER },
      method
    });
    if (res.status !== 200) {
      throw await createBlobsInternalError(res, { edgeAccess: this.edgeAccess, method, storeName });
    }
    const { url: signedURL } = await res.json();
    const userHeaders = encodedMetadata ? { [METADATA_HEADER_INTERNAL]: encodedMetadata } : void 0;
    return {
      headers: userHeaders,
      url: signedURL
    };
  }
  async makeRequest({
    body,
    conditions = {},
    consistency,
    headers: extraHeaders,
    key,
    metadata,
    method,
    parameters,
    storeName
  }) {
    const { headers: baseHeaders = {}, url } = await this.getFinalRequest({
      consistency,
      key,
      metadata,
      method,
      parameters,
      storeName
    });
    const headers = {
      ...baseHeaders,
      ...extraHeaders
    };
    if (method === "put") {
      headers["cache-control"] = "max-age=0, stale-while-revalidate=60";
    }
    if ("onlyIfMatch" in conditions && conditions.onlyIfMatch) {
      headers["if-match"] = conditions.onlyIfMatch;
    } else if ("onlyIfNew" in conditions && conditions.onlyIfNew) {
      headers["if-none-match"] = "*";
    }
    const options = {
      body,
      headers,
      method
    };
    if (body instanceof ReadableStream) {
      options.duplex = "half";
    }
    const usesSignedUrl = !this.edgeURL && key !== void 0 && storeName !== void 0 && method !== "head" && method !== "delete";
    let getRetryUrl;
    if (usesSignedUrl) {
      getRetryUrl = async () => {
        const finalRequest = await this.getFinalRequest({ consistency, key, metadata, method, parameters, storeName });
        return finalRequest.url;
      };
    }
    return fetchAndRetry(this.fetch, url, options, void 0, getRetryUrl);
  }
};
var getClientOptions = (options, contextOverride) => {
  const context = contextOverride ?? getEnvironmentContext();
  const siteID = context.siteID ?? options.siteID;
  const token = context.token ?? options.token;
  if (!siteID || !token) {
    throw new MissingBlobsEnvironmentError(["siteID", "token"]);
  }
  if (options.region !== void 0 && !isValidRegion(options.region)) {
    throw new InvalidBlobsRegionError(options.region);
  }
  const clientOptions = {
    apiURL: context.apiURL ?? options.apiURL,
    consistency: options.consistency,
    edgeURL: context.edgeURL ?? options.edgeURL,
    fetch: options.fetch,
    region: options.region,
    siteID,
    token,
    uncachedEdgeURL: context.uncachedEdgeURL ?? options.uncachedEdgeURL
  };
  return clientOptions;
};

// node_modules/@netlify/blobs/dist/main.js
var LEGACY_STORE_INTERNAL_PREFIX = "netlify-internal/legacy-namespace/";
var STATUS_OK = 200;
var STATUS_PRE_CONDITION_FAILED = 412;
var STATUS_CONFLICT = 409;
var Store = class _Store {
  constructor(options) {
    this.client = options.client;
    if ("deployID" in options) {
      _Store.validateDeployID(options.deployID);
      let name = DEPLOY_STORE_PREFIX + options.deployID;
      if (options.name) {
        name += `:${options.name}`;
      }
      this.name = name;
    } else if (options.name.startsWith(LEGACY_STORE_INTERNAL_PREFIX)) {
      const storeName = options.name.slice(LEGACY_STORE_INTERNAL_PREFIX.length);
      _Store.validateStoreName(storeName);
      this.name = storeName;
    } else {
      _Store.validateStoreName(options.name);
      this.name = SITE_STORE_PREFIX + options.name;
    }
  }
  async delete(key) {
    const res = await this.client.makeRequest({ key, method: "delete", storeName: this.name });
    await discardBody(res);
    if (![200, 204, 404].includes(res.status)) {
      throw new BlobsInternalError(res, {
        edgeAccess: this.client.edgeAccess,
        method: "delete",
        storeName: this.name
      });
    }
  }
  async deleteAll() {
    let totalDeletedBlobs = 0;
    let hasMore = true;
    while (hasMore) {
      const res = await this.client.makeRequest({ method: "delete", storeName: this.name });
      if (res.status !== 200) {
        await discardBody(res);
        throw new BlobsInternalError(res, {
          edgeAccess: this.client.edgeAccess,
          method: "delete",
          storeName: this.name
        });
      }
      const data = await res.json();
      if (typeof data.blobs_deleted !== "number") {
        throw new BlobsInternalError(res);
      }
      totalDeletedBlobs += data.blobs_deleted;
      hasMore = typeof data.has_more === "boolean" && data.has_more;
    }
    return {
      deletedBlobs: totalDeletedBlobs
    };
  }
  async get(key, options) {
    return withSpan(options?.span, "blobs.get", async (span) => {
      const { consistency, type } = options ?? {};
      span?.setAttributes({
        "blobs.store": this.name,
        "blobs.key": key,
        "blobs.type": type,
        "blobs.method": "GET",
        "blobs.consistency": consistency
      });
      const res = await this.client.makeRequest({
        consistency,
        key,
        method: "get",
        storeName: this.name
      });
      span?.setAttributes({
        "blobs.response.body.size": res.headers.get("content-length") ?? void 0,
        "blobs.response.status": res.status
      });
      if (res.status === 404) {
        await discardBody(res);
        return null;
      }
      if (res.status !== 200) {
        await discardBody(res);
        throw new BlobsInternalError(res);
      }
      if (type === void 0 || type === "text") {
        return res.text();
      }
      if (type === "arrayBuffer") {
        return res.arrayBuffer();
      }
      if (type === "blob") {
        return res.blob();
      }
      if (type === "json") {
        return res.json();
      }
      if (type === "stream") {
        return res.body;
      }
      await discardBody(res);
      throw new BlobsInternalError(res);
    });
  }
  async getMetadata(key, options = {}) {
    return withSpan(options?.span, "blobs.getMetadata", async (span) => {
      span?.setAttributes({
        "blobs.store": this.name,
        "blobs.key": key,
        "blobs.method": "HEAD",
        "blobs.consistency": options.consistency
      });
      const res = await this.client.makeRequest({
        consistency: options.consistency,
        key,
        method: "head",
        storeName: this.name
      });
      span?.setAttributes({
        "blobs.response.status": res.status
      });
      if (res.status === 404) {
        return null;
      }
      if (res.status !== 200 && res.status !== 304) {
        throw new BlobsInternalError(res);
      }
      const etag = res?.headers.get("etag") ?? void 0;
      const metadata = getMetadataFromResponse(res);
      const result = {
        etag,
        metadata
      };
      return result;
    });
  }
  async getWithMetadata(key, options) {
    return withSpan(options?.span, "blobs.getWithMetadata", async (span) => {
      const { consistency, etag: requestETag, type } = options ?? {};
      const headers = requestETag ? { "if-none-match": requestETag } : void 0;
      span?.setAttributes({
        "blobs.store": this.name,
        "blobs.key": key,
        "blobs.method": "GET",
        "blobs.consistency": options?.consistency,
        "blobs.type": type,
        "blobs.request.etag": requestETag
      });
      const res = await this.client.makeRequest({
        consistency,
        headers,
        key,
        method: "get",
        storeName: this.name
      });
      const responseETag = res?.headers.get("etag") ?? void 0;
      span?.setAttributes({
        "blobs.response.body.size": res.headers.get("content-length") ?? void 0,
        "blobs.response.etag": responseETag,
        "blobs.response.status": res.status
      });
      if (res.status === 404) {
        await discardBody(res);
        return null;
      }
      if (res.status !== 200 && res.status !== 304) {
        await discardBody(res);
        throw new BlobsInternalError(res);
      }
      const metadata = getMetadataFromResponse(res);
      const result = {
        etag: responseETag,
        metadata
      };
      if (res.status === 304 && requestETag) {
        return { data: null, ...result };
      }
      if (type === void 0 || type === "text") {
        return { data: await res.text(), ...result };
      }
      if (type === "arrayBuffer") {
        return { data: await res.arrayBuffer(), ...result };
      }
      if (type === "blob") {
        return { data: await res.blob(), ...result };
      }
      if (type === "json") {
        return { data: await res.json(), ...result };
      }
      if (type === "stream") {
        return { data: res.body, ...result };
      }
      await discardBody(res);
      throw new Error(`Invalid 'type' property: ${type}. Expected: arrayBuffer, blob, json, stream, or text.`);
    });
  }
  list(options = {}) {
    return withSpan(options.span, "blobs.list", (span) => {
      span?.setAttributes({
        "blobs.store": this.name,
        "blobs.method": "GET",
        "blobs.list.paginate": options.paginate ?? false
      });
      const iterator = this.getListIterator(options);
      if (options.paginate) {
        return iterator;
      }
      return collectIterator(iterator).then(
        (items) => items.reduce(
          (acc, item) => ({
            blobs: [...acc.blobs, ...item.blobs],
            directories: [...acc.directories, ...item.directories]
          }),
          { blobs: [], directories: [] }
        )
      );
    });
  }
  async set(key, data, options = {}) {
    return withSpan(options.span, "blobs.set", async (span) => {
      span?.setAttributes({
        "blobs.store": this.name,
        "blobs.key": key,
        "blobs.method": "PUT",
        "blobs.data.size": typeof data == "string" ? data.length : data instanceof Blob ? data.size : data.byteLength,
        "blobs.data.type": typeof data == "string" ? "string" : data instanceof Blob ? "blob" : "arrayBuffer",
        "blobs.atomic": Boolean(options.onlyIfMatch ?? options.onlyIfNew)
      });
      _Store.validateKey(key);
      const conditions = _Store.getConditions(options);
      const res = await this.client.makeRequest({
        conditions,
        body: data,
        key,
        metadata: options.metadata,
        method: "put",
        storeName: this.name
      });
      const etag = res.headers.get("etag") ?? "";
      span?.setAttributes({
        "blobs.response.etag": etag,
        "blobs.response.status": res.status
      });
      if (conditions) {
        if (res.status === STATUS_PRE_CONDITION_FAILED || res.status === STATUS_CONFLICT) {
          await discardBody(res);
          return { modified: false };
        }
        if (res.ok) {
          await discardBody(res);
          return { etag, modified: true };
        }
        throw await createBlobsInternalError(res, {
          edgeAccess: this.client.edgeAccess,
          method: "put",
          storeName: this.name
        });
      }
      if (res.status === STATUS_OK) {
        await discardBody(res);
        return {
          etag,
          modified: true
        };
      }
      throw await createBlobsInternalError(res, {
        edgeAccess: this.client.edgeAccess,
        method: "put",
        storeName: this.name
      });
    });
  }
  async setJSON(key, data, options = {}) {
    return withSpan(options.span, "blobs.setJSON", async (span) => {
      span?.setAttributes({
        "blobs.store": this.name,
        "blobs.key": key,
        "blobs.method": "PUT",
        "blobs.data.type": "json",
        "blobs.atomic": Boolean(options.onlyIfMatch ?? options.onlyIfNew)
      });
      _Store.validateKey(key);
      const conditions = _Store.getConditions(options);
      const payload = JSON.stringify(data);
      const headers = {
        "content-type": "application/json"
      };
      const res = await this.client.makeRequest({
        conditions,
        body: payload,
        headers,
        key,
        metadata: options.metadata,
        method: "put",
        storeName: this.name
      });
      const etag = res.headers.get("etag") ?? "";
      span?.setAttributes({
        "blobs.response.etag": etag,
        "blobs.response.status": res.status
      });
      if (conditions) {
        if (res.status === STATUS_PRE_CONDITION_FAILED || res.status === STATUS_CONFLICT) {
          await discardBody(res);
          return { modified: false };
        }
        if (res.ok) {
          await discardBody(res);
          return { etag, modified: true };
        }
        throw await createBlobsInternalError(res, {
          edgeAccess: this.client.edgeAccess,
          method: "put",
          storeName: this.name
        });
      }
      if (res.status === STATUS_OK) {
        await discardBody(res);
        return {
          etag,
          modified: true
        };
      }
      throw await createBlobsInternalError(res, {
        edgeAccess: this.client.edgeAccess,
        method: "put",
        storeName: this.name
      });
    });
  }
  static formatListResultBlob(result) {
    if (!result.key) {
      return null;
    }
    return {
      etag: result.etag,
      key: result.key
    };
  }
  static getConditions(options) {
    if ("onlyIfMatch" in options && "onlyIfNew" in options) {
      throw new Error(
        `The 'onlyIfMatch' and 'onlyIfNew' options are mutually exclusive. Using 'onlyIfMatch' will make the write succeed only if there is an entry for the key with the given content, while 'onlyIfNew' will make the write succeed only if there is no entry for the key.`
      );
    }
    if ("onlyIfMatch" in options && options.onlyIfMatch) {
      if (typeof options.onlyIfMatch !== "string") {
        throw new Error(`The 'onlyIfMatch' property expects a string representing an ETag.`);
      }
      return {
        onlyIfMatch: options.onlyIfMatch
      };
    }
    if ("onlyIfNew" in options && options.onlyIfNew) {
      if (typeof options.onlyIfNew !== "boolean") {
        throw new Error(
          `The 'onlyIfNew' property expects a boolean indicating whether the write should fail if an entry for the key already exists.`
        );
      }
      return {
        onlyIfNew: true
      };
    }
  }
  static validateKey(key) {
    if (key === "") {
      throw new Error("Blob key must not be empty.");
    }
    if (key.startsWith("/") || key.startsWith("%2F")) {
      throw new Error("Blob key must not start with forward slash (/).");
    }
    if (new TextEncoder().encode(key).length > 600) {
      throw new Error(
        "Blob key must be a sequence of Unicode characters whose UTF-8 encoding is at most 600 bytes long."
      );
    }
  }
  static validateDeployID(deployID) {
    if (!/^\w{1,24}$/.test(deployID)) {
      throw new Error(`'${deployID}' is not a valid Netlify deploy ID.`);
    }
  }
  static validateStoreName(name) {
    if (name.includes("/") || name.includes("%2F")) {
      throw new Error("Store name must not contain forward slashes (/).");
    }
    if (new TextEncoder().encode(name).length > 64) {
      throw new Error(
        "Store name must be a sequence of Unicode characters whose UTF-8 encoding is at most 64 bytes long."
      );
    }
  }
  getListIterator(options) {
    const { client, name: storeName } = this;
    const parameters = {};
    if (options?.prefix) {
      parameters.prefix = options.prefix;
    }
    if (options?.directories) {
      parameters.directories = "true";
    }
    return {
      [Symbol.asyncIterator]() {
        let currentCursor = null;
        let done = false;
        return {
          async next() {
            return withSpan(options?.span, "blobs.list.next", async (span) => {
              span?.setAttributes({
                "blobs.store": storeName,
                "blobs.method": "GET",
                "blobs.list.paginate": options?.paginate ?? false,
                "blobs.list.done": done,
                "blobs.list.cursor": currentCursor ?? void 0
              });
              if (done) {
                return { done: true, value: void 0 };
              }
              const nextParameters = { ...parameters };
              if (currentCursor !== null) {
                nextParameters.cursor = currentCursor;
              }
              const res = await client.makeRequest({
                method: "get",
                parameters: nextParameters,
                storeName
              });
              span?.setAttributes({
                "blobs.response.status": res.status
              });
              let blobs = [];
              let directories = [];
              if (![200, 204, 404].includes(res.status)) {
                await discardBody(res);
                throw new BlobsInternalError(res);
              }
              if (res.status === 404) {
                await discardBody(res);
                done = true;
              } else {
                const page = await res.json();
                if (page.next_cursor) {
                  currentCursor = page.next_cursor;
                } else {
                  done = true;
                }
                blobs = (page.blobs ?? []).map(_Store.formatListResultBlob).filter(Boolean);
                directories = page.directories ?? [];
              }
              return {
                done: false,
                value: {
                  blobs,
                  directories
                }
              };
            });
          }
        };
      }
    };
  }
};
var getDeployStoreRegion = (clientOptions, context) => {
  if (clientOptions.region) {
    return clientOptions.region;
  }
  if (clientOptions.edgeURL || clientOptions.uncachedEdgeURL) {
    if (!context.primaryRegion) {
      throw new Error(
        "When accessing a deploy store, the Netlify Blobs client needs to be configured with a region, and one was not found in the environment. To manually set the region, set the `region` property in the store options. If you are using the Netlify CLI, you may have an outdated version; run `npm install -g netlify-cli@latest` to update and try again."
      );
    }
    return context.primaryRegion;
  }
  return REGION_AUTO;
};
var getStore = (input, options) => {
  if (typeof input === "string") {
    const contextOverride = options?.siteID && options?.token ? { siteID: options?.siteID, token: options?.token } : void 0;
    const clientOptions = getClientOptions(options ?? {}, contextOverride);
    const client = new Client(clientOptions);
    return new Store({ client, name: input });
  }
  if (typeof input?.name === "string") {
    const { name } = input;
    const contextOverride = input?.siteID && input?.token ? { siteID: input?.siteID, token: input?.token } : void 0;
    const clientOptions = getClientOptions(input, contextOverride);
    if (!name) {
      throw new MissingBlobsEnvironmentError(["name"]);
    }
    const client = new Client(clientOptions);
    return new Store({ client, name });
  }
  if (typeof input?.deployID === "string") {
    const context = getEnvironmentContext();
    const clientOptions = getClientOptions(input, context);
    const { deployID } = input;
    if (!deployID) {
      throw new MissingBlobsEnvironmentError(["deployID"]);
    }
    clientOptions.region = getDeployStoreRegion(clientOptions, context);
    const client = new Client(clientOptions);
    return new Store({ client, deployID });
  }
  throw new Error(
    "The `getStore` method requires the name of the store as a string or as the `name` property of an options object"
  );
};

// src/api.mjs
import crypto from "node:crypto";
var STORE_NAME = "mc-agency-dashboard";
var STATE_KEY = "state-v1";
var TOKEN_TTL_SECONDS = 12 * 60 * 60;
var COLLECTIONS = ["projects", "contents", "metrics", "appointments", "requests", "invoices"];
var CHANNELS = ["instagram", "facebook", "ads", "website"];
var METRIC_KEYS = [
  "views",
  "reach",
  "interactions",
  "followers",
  "profileVisits",
  "messages",
  "spend",
  "impressions",
  "clicks",
  "results",
  "sessions",
  "contacts",
  "calls"
];
var loginAttempts = /* @__PURE__ */ new Map();
function nowIso() {
  return (/* @__PURE__ */ new Date()).toISOString();
}
function id(prefix) {
  return `${prefix}_${crypto.randomUUID()}`;
}
function json(statusCode, body) {
  return {
    statusCode,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    },
    body: JSON.stringify(body)
  };
}
function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}
function cleanString(value, field, max = 500, required = false) {
  if (value === void 0 || value === null) value = "";
  if (typeof value !== "string") fail(400, `${field} non valido`);
  const cleaned = value.trim();
  if (required && !cleaned) fail(400, `${field} obbligatorio`);
  if (cleaned.length > max) fail(400, `${field} troppo lungo`);
  return cleaned;
}
function cleanNumber(value, field, { min = 0, max = 1e8, required = false } = {}) {
  if (value === "" || value === void 0 || value === null) {
    if (required) fail(400, `${field} obbligatorio`);
    return 0;
  }
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) fail(400, `${field} non valido`);
  return Math.round(number * 100) / 100;
}
function cleanDate(value, field, required = false) {
  const date = cleanString(value, field, 10, required);
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) fail(400, `${field} non valida`);
  if (date && Number.isNaN(Date.parse(`${date}T00:00:00Z`))) fail(400, `${field} non valida`);
  return date;
}
function cleanMonth(value) {
  const month = cleanString(value, "Mese", 7, true);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) fail(400, "Mese non valido");
  return month;
}
function cleanEnum(value, field, allowed, fallback) {
  const cleaned = cleanString(value || fallback, field, 40, true);
  if (!allowed.includes(cleaned)) fail(400, `${field} non valido`);
  return cleaned;
}
function timingSafeEqualText(a, b) {
  const left = crypto.createHash("sha256").update(String(a)).digest();
  const right = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(left, right);
}
function hashCode(code, salt) {
  return crypto.createHash("sha256").update(`${salt}:${code}`).digest("hex");
}
function makeClientCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(12);
  const raw = [...bytes].map((byte) => alphabet[byte % alphabet.length]).join("");
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}
function signToken(payload, secret) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${signature}`;
}
function verifyToken(token, secret) {
  if (!token || typeof token !== "string") fail(401, "Accesso richiesto");
  const [body, signature] = token.split(".");
  if (!body || !signature) fail(401, "Sessione non valida");
  const expected = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  if (!timingSafeEqualText(signature, expected)) fail(401, "Sessione non valida");
  let payload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    fail(401, "Sessione non valida");
  }
  if (!payload.exp || payload.exp < Math.floor(Date.now() / 1e3)) fail(401, "Sessione scaduta, accedi di nuovo");
  if (!["agency", "client"].includes(payload.role)) fail(401, "Sessione non valida");
  if (payload.role === "client" && !payload.clientId) fail(401, "Sessione non valida");
  return payload;
}
function seedState() {
  const createdAt = nowIso();
  const clientId = "client_digaspero";
  return {
    version: 1,
    clients: [{
      id: clientId,
      name: "Di Gaspero",
      monthlyFee: 900,
      notes: "Canone mensile: sito, consulenza, gestione social e video.",
      accessCodeHash: null,
      accessCodeSalt: null,
      createdAt,
      updatedAt: createdAt
    }],
    projects: [
      {
        id: "project_digaspero_sito",
        clientId,
        title: "Sito web Di Gaspero",
        description: "Sito aziendale realizzato da MC Agency.",
        status: "completed",
        progress: 100,
        dueDate: "",
        createdAt,
        updatedAt: createdAt
      },
      {
        id: "project_digaspero_social",
        clientId,
        title: "Gestione social e video",
        description: "Attivit\xE0 continuativa di contenuti e gestione social.",
        status: "in_progress",
        progress: 50,
        dueDate: "",
        createdAt,
        updatedAt: createdAt
      }
    ],
    contents: [],
    metrics: [],
    appointments: [],
    requests: [],
    invoices: []
  };
}
function normalizeState(state) {
  const base = seedState();
  if (!state || typeof state !== "object") return base;
  return {
    version: 1,
    clients: Array.isArray(state.clients) ? state.clients : [],
    projects: Array.isArray(state.projects) ? state.projects : [],
    contents: Array.isArray(state.contents) ? state.contents : [],
    metrics: Array.isArray(state.metrics) ? state.metrics : [],
    appointments: Array.isArray(state.appointments) ? state.appointments : [],
    requests: Array.isArray(state.requests) ? state.requests : [],
    invoices: Array.isArray(state.invoices) ? state.invoices : []
  };
}
async function readState(store) {
  const result = await store.getWithMetadata(STATE_KEY, { type: "json", consistency: "strong" });
  if (!result) {
    const state = seedState();
    const written = await store.setJSON(STATE_KEY, state, { onlyIfNew: true });
    if (written?.modified === false) return readState(store);
    return { state, etag: written?.etag || null };
  }
  return { state: normalizeState(result.data), etag: result.etag || null };
}
async function mutateState(store, mutator) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const { state, etag } = await readState(store);
    const result = mutator(state);
    const options = etag ? { onlyIfMatch: etag } : {};
    const written = await store.setJSON(STATE_KEY, state, options);
    if (written?.modified !== false) return { state, result };
  }
  fail(409, "Dati aggiornati da un altro utente: riprova");
}
function publicClient(client, agency = false) {
  const result = {
    id: client.id,
    name: client.name,
    monthlyFee: client.monthlyFee,
    notes: agency ? client.notes || "" : "",
    createdAt: client.createdAt,
    updatedAt: client.updatedAt
  };
  if (agency) result.hasAccessCode = Boolean(client.accessCodeHash);
  return result;
}
function filteredState(state, auth) {
  if (auth.role === "agency") {
    return {
      clients: state.clients.map((client2) => publicClient(client2, true)),
      projects: state.projects,
      contents: state.contents,
      metrics: state.metrics,
      appointments: state.appointments,
      requests: state.requests,
      invoices: state.invoices
    };
  }
  const client = state.clients.find((item) => item.id === auth.clientId);
  if (!client) fail(401, "Cliente non pi\xF9 attivo");
  const own = (items) => items.filter((item) => item.clientId === auth.clientId);
  return {
    clients: [publicClient(client, false)],
    projects: own(state.projects),
    contents: own(state.contents),
    metrics: own(state.metrics),
    appointments: own(state.appointments),
    requests: own(state.requests),
    invoices: own(state.invoices)
  };
}
function requireAgency(auth) {
  if (auth.role !== "agency") fail(403, "Operazione riservata all\u2019agenzia");
}
function requireClientExists(state, clientId) {
  const client = state.clients.find((item) => item.id === clientId);
  if (!client) fail(400, "Cliente non trovato");
  return client;
}
function sanitizeEntity(collection, input, existing = {}) {
  const base = { ...existing };
  const clientId = cleanString(input.clientId ?? base.clientId, "Cliente", 100, true);
  const common = {
    id: base.id || id(collection.slice(0, -1)),
    clientId,
    createdAt: base.createdAt || nowIso(),
    updatedAt: nowIso()
  };
  if (collection === "projects") {
    return {
      ...common,
      title: cleanString(input.title ?? base.title, "Titolo", 160, true),
      description: cleanString(input.description ?? base.description, "Descrizione", 1200),
      status: cleanEnum(input.status ?? base.status, "Stato", ["planned", "in_progress", "waiting", "completed"], "planned"),
      progress: cleanNumber(input.progress ?? base.progress, "Avanzamento", { min: 0, max: 100 }),
      dueDate: cleanDate(input.dueDate ?? base.dueDate, "Scadenza")
    };
  }
  if (collection === "contents") {
    const mediaUrl = cleanString(input.mediaUrl ?? base.mediaUrl, "Link anteprima", 1e3);
    if (mediaUrl && !/^https?:\/\//i.test(mediaUrl)) fail(400, "Link anteprima non valido: usa http:// o https://");
    return {
      ...common,
      title: cleanString(input.title ?? base.title, "Titolo", 160, true),
      type: cleanEnum(input.type ?? base.type, "Tipo", ["reel", "post", "story", "video", "altro"], "post"),
      scheduledDate: cleanDate(input.scheduledDate ?? base.scheduledDate, "Data pubblicazione"),
      caption: cleanString(input.caption ?? base.caption, "Testo", 3e3),
      mediaUrl,
      status: cleanEnum(input.status ?? base.status, "Stato", ["draft", "waiting_approval", "approved", "changes_requested", "published"], "draft"),
      decisionNote: cleanString(input.decisionNote ?? base.decisionNote, "Nota cliente", 1e3)
    };
  }
  if (collection === "metrics") {
    const values = {};
    const source = input.values && typeof input.values === "object" ? input.values : base.values || {};
    for (const key of METRIC_KEYS) values[key] = cleanNumber(source[key], key, { min: 0, max: 1e9 });
    return {
      ...common,
      month: cleanMonth(input.month ?? base.month),
      channel: cleanEnum(input.channel ?? base.channel, "Canale", CHANNELS, "instagram"),
      values,
      note: cleanString(input.note ?? base.note, "Nota", 1e3)
    };
  }
  if (collection === "appointments") {
    const time = cleanString(input.time ?? base.time, "Ora", 5);
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) fail(400, "Ora non valida");
    return {
      ...common,
      title: cleanString(input.title ?? base.title, "Titolo", 160, true),
      date: cleanDate(input.date ?? base.date, "Data", true),
      time,
      location: cleanString(input.location ?? base.location, "Luogo o link", 500),
      notes: cleanString(input.notes ?? base.notes, "Note", 1200)
    };
  }
  if (collection === "requests") {
    return {
      ...common,
      title: cleanString(input.title ?? base.title, "Titolo", 160, true),
      message: cleanString(input.message ?? base.message, "Messaggio", 3e3, true),
      status: cleanEnum(input.status ?? base.status, "Stato", ["open", "in_progress", "done"], "open"),
      createdBy: cleanEnum(input.createdBy ?? base.createdBy, "Autore", ["agency", "client"], "agency")
    };
  }
  if (collection === "invoices") {
    return {
      ...common,
      title: cleanString(input.title ?? base.title, "Descrizione", 200, true),
      amount: cleanNumber(input.amount ?? base.amount, "Importo", { min: 0, max: 1e7, required: true }),
      dueDate: cleanDate(input.dueDate ?? base.dueDate, "Scadenza", true),
      status: cleanEnum(input.status ?? base.status, "Stato", ["due", "paid", "overdue"], "due"),
      note: cleanString(input.note ?? base.note, "Nota", 1e3)
    };
  }
  fail(400, "Sezione non valida");
}
function checkRateLimit(event) {
  const ip = event.headers?.["x-nf-client-connection-ip"] || event.headers?.["x-forwarded-for"]?.split(",")[0] || "unknown";
  const key = String(ip).trim();
  const now = Date.now();
  const recent = (loginAttempts.get(key) || []).filter((time) => now - time < 10 * 60 * 1e3);
  if (recent.length >= 15) fail(429, "Troppi tentativi: riprova tra qualche minuto");
  recent.push(now);
  loginAttempts.set(key, recent);
}
function parseBody(event) {
  if (!event.body) return {};
  if (event.body.length > 1e5) fail(413, "Richiesta troppo grande");
  try {
    return JSON.parse(event.body);
  } catch {
    fail(400, "Dati non validi");
  }
}
function routeFromEvent(event) {
  const path = event.path || "";
  const marker = "/api/";
  const index = path.indexOf(marker);
  if (index >= 0) return `/${path.slice(index + marker.length)}`.replace(/\/$/, "") || "/";
  const functionMarker = "/.netlify/functions/api";
  const functionIndex = path.indexOf(functionMarker);
  if (functionIndex >= 0) return path.slice(functionIndex + functionMarker.length).replace(/\/$/, "") || "/";
  return path.replace(/\/$/, "") || "/";
}
function createHandler({ getStoreImpl = getStore, env = process.env } = {}) {
  return async (event) => {
    try {
      const agencyPassword = env.AGENCY_PASSWORD || "";
      const authSecret = env.AUTH_SECRET || "";
      if (!agencyPassword || agencyPassword.length < 10 || authSecret.length < 32) {
        return json(503, {
          error: "Dashboard non ancora configurata: imposta AGENCY_PASSWORD (minimo 10 caratteri) e AUTH_SECRET (minimo 32 caratteri) nelle variabili d\u2019ambiente Netlify, poi fai un nuovo deploy."
        });
      }
      const route = routeFromEvent(event);
      const method = event.httpMethod || "GET";
      const store = getStoreImpl({ name: STORE_NAME, consistency: "strong" });
      if (method === "POST" && route === "/login/agency") {
        checkRateLimit(event);
        const body = parseBody(event);
        const password = cleanString(body.password, "Password", 500, true);
        if (!timingSafeEqualText(password, agencyPassword)) fail(401, "Password agenzia non corretta");
        const token2 = signToken({ role: "agency", exp: Math.floor(Date.now() / 1e3) + TOKEN_TTL_SECONDS }, authSecret);
        return json(200, { token: token2, role: "agency" });
      }
      if (method === "POST" && route === "/login/client") {
        checkRateLimit(event);
        const body = parseBody(event);
        const code = cleanString(body.code, "Codice cliente", 100, true).toUpperCase();
        const { state } = await readState(store);
        const client = state.clients.find((item) => item.accessCodeHash && item.accessCodeSalt && timingSafeEqualText(hashCode(code, item.accessCodeSalt), item.accessCodeHash));
        if (!client) fail(401, "Codice cliente non corretto o non ancora generato dall\u2019agenzia");
        const token2 = signToken({
          role: "client",
          clientId: client.id,
          exp: Math.floor(Date.now() / 1e3) + TOKEN_TTL_SECONDS
        }, authSecret);
        return json(200, { token: token2, role: "client", client: publicClient(client, false) });
      }
      const authHeader = event.headers?.authorization || event.headers?.Authorization || "";
      const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
      const auth = verifyToken(token, authSecret);
      if (method === "GET" && route === "/bootstrap") {
        const { state } = await readState(store);
        return json(200, { role: auth.role, clientId: auth.clientId || null, data: filteredState(state, auth) });
      }
      if (method === "POST" && route === "/mutate") {
        const body = parseBody(event);
        const action = cleanString(body.action, "Azione", 60, true);
        let extra = {};
        const { state } = await mutateState(store, (draft) => {
          if (action === "createClient" || action === "updateClient") {
            requireAgency(auth);
            const existing = action === "updateClient" ? requireClientExists(draft, cleanString(body.id, "Cliente", 100, true)) : null;
            const client = {
              ...existing || {},
              id: existing?.id || id("client"),
              name: cleanString(body.name ?? existing?.name, "Nome azienda", 160, true),
              monthlyFee: cleanNumber(body.monthlyFee ?? existing?.monthlyFee, "Canone mensile", { min: 0, max: 1e6 }),
              notes: cleanString(body.notes ?? existing?.notes, "Note interne", 1500),
              accessCodeHash: existing?.accessCodeHash || null,
              accessCodeSalt: existing?.accessCodeSalt || null,
              createdAt: existing?.createdAt || nowIso(),
              updatedAt: nowIso()
            };
            if (existing) draft.clients = draft.clients.map((item) => item.id === client.id ? client : item);
            else draft.clients.push(client);
            extra = { client: publicClient(client, true) };
            return;
          }
          if (action === "deleteClient") {
            requireAgency(auth);
            const clientId = cleanString(body.id, "Cliente", 100, true);
            requireClientExists(draft, clientId);
            draft.clients = draft.clients.filter((item) => item.id !== clientId);
            for (const collection of COLLECTIONS) {
              draft[collection] = draft[collection].filter((item) => item.clientId !== clientId);
            }
            return;
          }
          if (action === "regenerateCode") {
            requireAgency(auth);
            const client = requireClientExists(draft, cleanString(body.id, "Cliente", 100, true));
            const code = makeClientCode();
            const salt = crypto.randomBytes(16).toString("hex");
            client.accessCodeSalt = salt;
            client.accessCodeHash = hashCode(code, salt);
            client.updatedAt = nowIso();
            extra = { clientId: client.id, clientName: client.name, code };
            return;
          }
          if (action === "upsertEntity") {
            requireAgency(auth);
            const collection = cleanEnum(body.collection, "Sezione", COLLECTIONS, "projects");
            const input = body.entity && typeof body.entity === "object" ? body.entity : {};
            const existing = input.id ? draft[collection].find((item) => item.id === input.id) : null;
            if (input.id && !existing) fail(404, "Elemento non trovato");
            const entity = sanitizeEntity(collection, input, existing || {});
            requireClientExists(draft, entity.clientId);
            if (collection === "metrics") {
              const duplicate = draft.metrics.find((item) => item.id !== entity.id && item.clientId === entity.clientId && item.month === entity.month && item.channel === entity.channel);
              if (duplicate) {
                entity.id = duplicate.id;
                entity.createdAt = duplicate.createdAt;
                draft.metrics = draft.metrics.map((item) => item.id === entity.id ? entity : item);
                extra = { entity };
                return;
              }
            }
            if (existing) draft[collection] = draft[collection].map((item) => item.id === entity.id ? entity : item);
            else draft[collection].push(entity);
            extra = { entity };
            return;
          }
          if (action === "deleteEntity") {
            requireAgency(auth);
            const collection = cleanEnum(body.collection, "Sezione", COLLECTIONS, "projects");
            const entityId = cleanString(body.id, "Elemento", 120, true);
            const before = draft[collection].length;
            draft[collection] = draft[collection].filter((item) => item.id !== entityId);
            if (draft[collection].length === before) fail(404, "Elemento non trovato");
            return;
          }
          if (action === "decideContent") {
            if (auth.role !== "client") fail(403, "Solo il cliente pu\xF2 approvare i propri contenuti");
            const contentId = cleanString(body.id, "Contenuto", 120, true);
            const decision = cleanEnum(body.decision, "Decisione", ["approved", "changes_requested"], "approved");
            const content = draft.contents.find((item) => item.id === contentId && item.clientId === auth.clientId);
            if (!content) fail(404, "Contenuto non trovato");
            content.status = decision;
            content.decisionNote = cleanString(body.note, "Nota", 1e3);
            content.updatedAt = nowIso();
            extra = { entity: content };
            return;
          }
          if (action === "createRequest") {
            const clientId = auth.role === "client" ? auth.clientId : cleanString(body.clientId, "Cliente", 100, true);
            requireClientExists(draft, clientId);
            const entity = sanitizeEntity("requests", {
              clientId,
              title: body.title,
              message: body.message,
              status: "open",
              createdBy: auth.role
            });
            draft.requests.push(entity);
            extra = { entity };
            return;
          }
          fail(400, "Azione non valida");
        });
        return json(200, { ok: true, ...extra, data: filteredState(state, auth) });
      }
      return json(404, { error: "Endpoint non trovato" });
    } catch (error) {
      const status = Number(error.status) || 500;
      if (status >= 500) console.error(error);
      return json(status, { error: status >= 500 ? "Errore interno: riprova tra poco" : error.message });
    }
  };
}
var handle = createHandler();

// Formato attuale delle Netlify Functions: fornisce automaticamente l'accesso a Netlify Blobs.
var api_default = async (request, context) => {
  const headers = Object.fromEntries(request.headers);
  if (context?.ip) headers["x-nf-client-connection-ip"] = context.ip;
  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const result = await handle({
    httpMethod: request.method,
    path: new URL(request.url).pathname,
    headers,
    body: hasBody ? await request.text() : undefined
  });
  return new Response(result.body, { status: result.statusCode, headers: result.headers });
};
export {
  createHandler,
  api_default as default
};
