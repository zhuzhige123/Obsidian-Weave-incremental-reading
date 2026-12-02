import { describe, expect, it } from "vitest";
import {
	isCloudLicenseNetworkError,
	isCloudLicenseServiceUnavailableStatus,
} from "../license-cloud-network";

describe("license-cloud-network", () => {
	it("treats gateway and timeout statuses as service unavailable", () => {
		expect(isCloudLicenseServiceUnavailableStatus(0)).toBe(true);
		expect(isCloudLicenseServiceUnavailableStatus(408)).toBe(true);
		expect(isCloudLicenseServiceUnavailableStatus(502)).toBe(true);
		expect(isCloudLicenseServiceUnavailableStatus(503)).toBe(true);
		expect(isCloudLicenseServiceUnavailableStatus(504)).toBe(true);
		expect(isCloudLicenseServiceUnavailableStatus(400)).toBe(false);
		expect(isCloudLicenseServiceUnavailableStatus(200)).toBe(false);
	});

	it("detects common network failure shapes", () => {
		expect(isCloudLicenseNetworkError(new TypeError("Failed to fetch"))).toBe(
			true,
		);
		expect(
			isCloudLicenseNetworkError(
				Object.assign(new Error("aborted"), { name: "AbortError" }),
			),
		).toBe(true);
		expect(
			isCloudLicenseNetworkError(new Error("net::ERR_CONNECTION_REFUSED")),
		).toBe(true);
		expect(isCloudLicenseNetworkError(new Error("connect ETIMEDOUT"))).toBe(
			true,
		);
		expect(isCloudLicenseNetworkError(new Error("EMAIL_ALREADY_BOUND"))).toBe(
			false,
		);
	});
});
