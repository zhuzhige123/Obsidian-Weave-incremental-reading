/**
 * 许可证相关类型定义
 * 这是唯一的权威类型定义，所有其他地方必须导入使用此类型
 */

export type LicensedProduct =
	| "weave"
	| "weave-epub-reader"
	| "weave-incremental-reading";

export type LicenseEntitlement =
	| "weave-premium"
	| "epub-premium"
	| "ir-premium";

export type LicenseSource = "local" | "inherited";

/** 赞助署名展示偏好：公开昵称或默默支持（匿名） */
export type SponsorDisplayPreference = "named" | "anonymous";

/**
 * 赞助人资料（昵称 / 默默支持）与云端的同步状态。
 * 与设备席位 cloudSync 分开，避免互相干扰。
 */
export interface SponsorProfileSyncInfo {
	status: "pending" | "synced" | "failed";
	syncedAt?: string;
	errorMessage?: string;
}

/**
 * 云端同步状态
 */
export interface CloudSyncInfo {
	/** 同步状态 */
	status: "pending" | "synced" | "failed";
	/** 上次同步时间 */
	syncedAt: string;
	/** 上次验证时间 */
	lastValidatedAt: string;
	/**
	 * Persisted across restarts: cloud was unreachable after a soft offline keep.
	 * Blocks the durable 7-day skip until a real online cloud OK clears it.
	 */
	needsOnlineReconcile?: boolean;
	/** 设备ID */
	deviceId?: string;
	/** 已使用设备数 */
	devicesUsed?: number;
	/** 最大设备数 */
	devicesMax?: number;
	/** 错误信息 */
	errorMessage?: string;
}

/**
 * 许可证信息
 * 这是许可证数据的完整结构
 */
export interface LicenseInfo {
	// ===== 核心字段（v1 - 向后兼容） =====
	/** 激活码 */
	activationCode: string;
	/** 是否已激活 */
	isActivated: boolean;
	/** 激活时间 */
	activatedAt: string;
	/** 设备指纹 */
	deviceFingerprint: string;
	/** 过期时间 */
	expiresAt: string;
	/** 产品版本 */
	productVersion: string;
	/** 许可证类型 */
	licenseType: "lifetime" | "subscription";

	// ===== 扩展字段（v2 - 可选，向后兼容） =====
	/** 指纹版本号 */
	fingerprintVersion?: number;
	/** 绑定的邮箱（云端激活必需） */
	boundEmail?: string;
	/**
	 * 赞助人昵称（公开致谢名单展示名）。
	 * 首次写入后本地锁定；云端以首次绑定为准。
	 */
	sponsorNickname?: string;
	/**
	 * 署名偏好。未设置时对已激活用户可弹出补全邀请。
	 * `named` 需同时有 sponsorNickname；`anonymous` 表示默默支持。
	 */
	sponsorDisplayPreference?: SponsorDisplayPreference;
	/** 赞助人资料云端同步状态（与设备席位同步独立） */
	sponsorProfileSync?: SponsorProfileSyncInfo;
	/** 云端同步状态 */
	cloudSync?: CloudSyncInfo;
	/** 用户ID */
	userId?: string;
	/** 最大设备数 */
	maxDevices?: number;
	/** 原始功能列表 */
	features?: string[];
	/** 权限集合 */
	entitlements?: LicenseEntitlement[];
	/** 激活码签发的原始产品ID */
	issuedProductId?: string;
	/** 本地或继承来源 */
	source?: LicenseSource;
	/** 若为继承授权，对应源插件ID */
	sourcePluginId?: string;
	/** 附加元数据 */
	metadata?: Record<string, unknown>;
}

/**
 * 激活码数据结构（嵌入在激活码中的数据）
 */
export interface ActivationCodeData {
	/** 用户ID */
	userId: string;
	/** 产品ID */
	productId: string;
	/** 许可证类型 */
	licenseType: "lifetime" | "subscription";
	/** 过期时间 */
	expiresAt: string;
	/** 最大设备数 */
	maxDevices: number;
	/** 功能列表 */
	features: string[];
	/** 权限集合 */
	entitlements?: LicenseEntitlement[];
	/** 发行时间 */
	issuedAt: string;
	/** 附加元数据 */
	metadata?: Record<string, unknown>;
}

export interface LicenseStore {
	localLicenses: LicenseInfo[];
	updatedAt?: string;
	/** Set when the user explicitly removes local activation; blocks legacy license revival. */
	localLicensesClearedAt?: string;
}

export interface EffectiveLicenseState {
	product: LicensedProduct;
	localLicenses: LicenseInfo[];
	inheritedLicenses: LicenseInfo[];
	activeLicenses: LicenseInfo[];
	entitlements: LicenseEntitlement[];
	primaryLicense: LicenseInfo | null;
	isPremiumActive: boolean;
}

/**
 * 默认的许可证信息（未激活状态）
 */
export const DEFAULT_LICENSE_INFO: LicenseInfo = {
	activationCode: "",
	isActivated: false,
	activatedAt: "",
	deviceFingerprint: "",
	expiresAt: "",
	productVersion: "",
	licenseType: "lifetime",
	entitlements: [],
	source: "local",
};

export const DEFAULT_LICENSE_STORE: LicenseStore = {
	localLicenses: [],
};
