export type LicenseValidationIssueKind =
	| "network"
	| "device"
	| "incomplete"
	| "generic";

export interface LicenseValidationIssue {
	kind: LicenseValidationIssueKind;
	/** Raw validator message for generic fallback / debugging. */
	detail?: string;
}

export function classifyLicenseValidationError(
	error: string | undefined
): LicenseValidationIssue {
	const detail = (error || "").trim();
	const lowered = detail.toLowerCase();

	if (
		!detail ||
		detail.includes("网络") ||
		detail.includes("暂时不可用") ||
		detail.includes("云服务未配置") ||
		lowered.includes("network") ||
		lowered.includes("offline") ||
		lowered.includes("unavailable")
	) {
		return { kind: "network", detail: detail || undefined };
	}

	if (
		detail.includes("缺少绑定邮箱") ||
		detail.includes("数据不完整") ||
		lowered.includes("bound email") ||
		lowered.includes("incomplete")
	) {
		return { kind: "incomplete", detail };
	}

	if (
		detail.includes("挤占") ||
		detail.includes("其他设备") ||
		detail.includes("设备指纹") ||
		lowered.includes("device") ||
		lowered.includes("replaced")
	) {
		return { kind: "device", detail };
	}

	return { kind: "generic", detail: detail || undefined };
}

export function pickPreferredLicenseValidationIssue(
	issues: LicenseValidationIssue[]
): LicenseValidationIssue | null {
	if (issues.length === 0) {
		return null;
	}

	const priority: LicenseValidationIssueKind[] = [
		"network",
		"device",
		"incomplete",
		"generic",
	];
	for (const kind of priority) {
		const match = issues.find((issue) => issue.kind === kind);
		if (match) {
			return match;
		}
	}
	return issues[0] ?? null;
}
