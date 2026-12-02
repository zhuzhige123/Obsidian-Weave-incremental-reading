import { describe, expect, it } from "vitest";
import {
	classifyLicenseValidationError,
	pickPreferredLicenseValidationIssue,
} from "../license-validation-issue";

describe("classifyLicenseValidationError", () => {
	it("classifies network failures", () => {
		expect(classifyLicenseValidationError("许可证验证暂时不可用，请恢复网络后重试").kind).toBe(
			"network"
		);
		expect(classifyLicenseValidationError("云服务未配置，无法验证许可证").kind).toBe("network");
	});

	it("classifies incomplete local records", () => {
		expect(classifyLicenseValidationError("许可证缺少绑定邮箱，请重新激活").kind).toBe(
			"incomplete"
		);
	});

	it("classifies device conflicts", () => {
		expect(
			classifyLicenseValidationError(
				"云端验证失败，此设备可能已被其他设备挤占，请重新激活"
			).kind
		).toBe("device");
	});
});

describe("pickPreferredLicenseValidationIssue", () => {
	it("prefers network over generic", () => {
		expect(
			pickPreferredLicenseValidationIssue([
				{ kind: "generic", detail: "x" },
				{ kind: "network", detail: "y" },
			])?.kind
		).toBe("network");
	});
});
