/**
 * 云端授权请求的「连不上服务」判定。
 * 与业务拒绝（码错、邮箱已绑定等）区分，供离线激活入口与复检宽容共用。
 */

/** HTTP 状态：超时或网关/服务不可达，视为连不上激活服务 */
const CLOUD_SERVICE_UNAVAILABLE_STATUSES = new Set([0, 408, 502, 503, 504]);

const NETWORK_ERROR_MESSAGE_PATTERN =
	/network|fetch|econnrefused|enotfound|etimedout|econnreset|offline|failed to fetch|net::|err_connection|err_name_not_resolved|err_internet|err_timed_out|timed?\s*out|socket|unreachable|dns/i;

export function isCloudLicenseServiceUnavailableStatus(status: number): boolean {
	return CLOUD_SERVICE_UNAVAILABLE_STATUSES.has(status);
}

export function isCloudLicenseNetworkError(error: unknown): boolean {
	if (error instanceof TypeError) {
		return true;
	}
	if (!(error instanceof Error)) {
		return false;
	}
	if (error.name === "AbortError" || error.name === "TimeoutError") {
		return true;
	}
	return NETWORK_ERROR_MESSAGE_PATTERN.test(error.message);
}
