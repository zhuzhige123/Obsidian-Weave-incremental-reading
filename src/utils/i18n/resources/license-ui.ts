import type { AuthoringLanguage, TranslationKey } from "../types";

export const licenseUiTranslationOverrides: Record<
	AuthoringLanguage,
	TranslationKey
> = {
	"zh-CN": {
		about: {
			license: {
				activation: {
					activating: "激活中...",
					codePlaceholder: "请粘贴完整的激活码（通常约 500-800 字符）",
					confirmEmailPlaceholder: "请再次输入邮箱",
					sponsorNickname: "赞助人昵称",
					sponsorNicknameHint: "昵称将展示在公开致谢名单中；首次填写后不可自行修改",
					sponsorNicknameLockedHint: "昵称已锁定，将用于公开致谢；如需更正请联系支持",
					sponsorNicknamePlaceholder: "2-16 字符，将在致谢名单中展示",
					sponsorNicknamePublicTag: "公示展示",
					helpFormatBody:
						"激活码是一段较长的字符串，通常约 500-800 个字符，由两部分组成，并用点号分隔。",
					helpInputTips:
						"请完整复制激活码，包括所有字符\n激活码区分大小写，请确保准确输入\n如果激活码很长，建议使用粘贴功能\n激活码只能在授权设备上使用\n设备按 Obsidian 安装计算，不限库；满额时新设备激活会自动挤掉最久未登录的设备",
					helpTroubleshootingTips:
						"如果提示格式错误，请检查是否完整复制了激活码\n如果提示已过期，请联系支持获取新的激活码\n如果提示设备不匹配，可能需要进行设备迁移\n如果多次尝试失败，请等待 15 分钟后再试",
				},
				sponsorPrompt: {
					title: "补充署名",
					lead: "高级版已激活，留下昵称加入致谢名单",
					boundEmailMeta: "当前绑定邮箱：{email}",
					nicknameLabel: "赞助人昵称",
					nicknameHint: "将出现在公开致谢名单；提交后不可自行修改",
					nicknamePlaceholder: "例如：慕言",
					submitNamed: "提交昵称",
					submitAnonymous: "确认匿名",
					skip: "暂不填写",
					footer: "· 可稍后在设置中补充署名或选择匿名",
					versionLabel: "版本",
					premiumLabel: "高级版",
					activatedBadge: "已激活",
					codeLabel: "激活码",
					anonymousLabel: "默默支持（不公开署名）",
					settingsFillTitle: "赞助署名（可选）",
					settingsFillAfterAnonymousTitle: "改为公开署名",
					settingsFillHint: "填写后将同步到公开致谢名单；提交后不可自行修改",
					namedSuccess: "赞助署名已保存",
					anonymousSuccess: "已选择默默支持",
					savedPendingSync: "选择已保存，联网后将自动同步",
					submitFailed: "提交失败，请稍后重试",
				},
				statusCard: {
					currentProductLicense: "当前产品授权",
					currentProductLicenseCount: "当前产品授权数",
					deviceUsage: "激活设备",
					deviceRule: "设备规则",
					deviceSeatHint:
						"设备 = 一个 Obsidian 安装（不含库数量；同机多插件只占 1）。满额时新设备激活会自动挤掉最久未登录的设备。",
					epubReader: "Weave Reader",
					weaveReview: "Weave Review",
					licenseSource: "授权来源",
					relatedProduct: "关联产品",
					sharedLicense: "共享授权",
					sharedLicenseCount: "共享授权数",
					sharedLicenseFrom: "共享授权（来自 {product}）",
					sponsorNickname: "赞助昵称",
					saveCode: "保存激活码",
					resetLicense: "移除激活",
					verifyLicense: "重新验证",
					revalidating: "验证中…",
					verificationPending: "正在确认授权",
					verificationFailed: "云端验证未通过",
					verificationPendingMessage:
						"正在向云端确认授权。当前高级功能暂不可用；确认通过后将自动解锁。",
					networkIssue:
						"检测到网络连接故障，无法进行云端验证。高级功能在离线窗口内仍可使用；恢复网络后请点击「重新验证」。",
					deviceIssue:
						"云端未确认本机授权（可能已被其他设备占用），高级功能暂不可用。请联网后重新激活，或点击「重新验证」重试。",
					incompleteIssue:
						"本地许可证信息不完整（例如缺少绑定邮箱或权益），高级功能暂不可用。请重新激活。",
					genericIssue:
						"本地已有激活记录，但高级功能尚未解锁：云端授权确认未通过（{detail}）。请点「重新验证」或重新激活。",
					genericIssueFallback:
						"本地已有激活记录，但高级功能尚未解锁：云端授权确认未通过。请检查网络后点「重新验证」，或重新激活。",
					offlineGraceBadge: "离线可用",
					offlineGraceMessage:
						"当前为离线可用：暂时无法连接云端，高级功能仍可使用。离线可用约剩余 {days} 天；恢复网络后建议点「重新验证」对齐。",
					offlineGraceMessageLessThanOneDay:
						"当前为离线可用：暂时无法连接云端，高级功能仍可使用。离线可用将在 1 天内到期；恢复网络后请尽快点「重新验证」。",
				},
				notices: {
					resetConfirm: "确定要移除当前 Weave Incremental Reading 激活状态吗？",
					resetConfirmTitle: "确认移除激活",
					resetSuccess:
						"Weave Incremental Reading 激活已移除，当前插件已变为未激活状态",
					inheritedDisabled: "已关闭 Weave Review 共享授权，当前插件已切换为未激活状态",
					standaloneDescription:
						"支持独立 Weave Incremental Reading 激活码，同时可继承已安装 Weave Review 的有效高级授权。高级支持不单独售卖，也可使用系列激活码解锁。",
					verifyAction: "重新验证",
					verifyFailed: "重新验证失败，请稍后重试",
					verifyFailedWithReason: "重新验证失败：{reason}",
					verifySuccess: "云端授权确认成功，高级功能已恢复",
					revalidateStillFailed: "云端授权仍未确认通过，请检查网络或重新激活",
					noRecord: "当前没有可移除的激活记录",
					noSavableCode: "当前授权未提供可保存的激活码",
					codeCopied: "激活码已复制到剪贴板，请妥善保存",
					codeCopyFailed: "复制激活码失败，请稍后重试",
					removeAbnormal: "移除激活后状态仍异常，请稍后重试",
					removeFailed: "移除激活失败，请稍后重试",
					expiredNotice: "Weave Incremental Reading 许可证失效：{reason}",
					openSettingsAction: "前往设置",
					validationFailedShort: "验证失败",
				},
			},
		},
	},
	"en-US": {
		about: {
			license: {
				activation: {
					activating: "Activating...",
					codePlaceholder:
						"Paste the full activation code (usually around 500-800 characters)",
					confirmEmailPlaceholder: "Re-enter your email",
					sponsorNickname: "Sponsor nickname",
					sponsorNicknameHint:
						"Shown on the public thanks list; cannot be changed after the first submit",
					sponsorNicknameLockedHint:
						"Nickname is locked for the public thanks list; contact support to correct it",
					sponsorNicknamePlaceholder: "2–16 characters, shown on the thanks list",
					sponsorNicknamePublicTag: "Public",
					helpFormatBody:
						"An activation code is a long string, typically 500-800 characters, made of two parts separated by a period.",
					helpInputTips:
						"Copy the full activation code, including all characters\nActivation codes are case-sensitive\nIf the code is very long, pasting is recommended\nThe activation code can only be used on authorized devices\nDevices are counted per Obsidian install, not per vault. When full, activating on a new install replaces the least recently used device",
					helpTroubleshootingTips:
						"If you see a format error, make sure the full activation code was copied\nIf the code has expired, contact support for a new one\nIf the device does not match, you may need a device migration\nIf repeated attempts fail, wait 15 minutes before trying again",
				},
				sponsorPrompt: {
					title: "Add your name",
					lead: "Premium is active — leave a nickname for the thanks list",
					boundEmailMeta: "Bound email: {email}",
					nicknameLabel: "Sponsor nickname",
					nicknameHint: "Shown on the public thanks list; cannot be changed after submit",
					nicknamePlaceholder: "e.g. Mira",
					submitNamed: "Submit nickname",
					submitAnonymous: "Stay anonymous",
					skip: "Not now",
					footer: "· You can finish this later in Settings",
					versionLabel: "Version",
					premiumLabel: "Premium",
					activatedBadge: "Active",
					codeLabel: "Activation code",
					anonymousLabel: "Silent support (not listed publicly)",
					settingsFillTitle: "Sponsor name (optional)",
					settingsFillAfterAnonymousTitle: "Switch to public name",
					settingsFillHint:
						"Submitted names sync to the public thanks list and cannot be changed afterward",
					namedSuccess: "Sponsor name saved",
					anonymousSuccess: "Silent support selected",
					savedPendingSync: "Saved locally; will sync when you're back online",
					submitFailed: "Could not submit. Please try again later.",
				},
				statusCard: {
					currentProductLicense: "Current product license",
					currentProductLicenseCount: "Current product licenses",
					deviceUsage: "Activated devices",
					deviceRule: "Device rule",
					deviceSeatHint:
						"A device is one Obsidian install (vaults do not count; multiple Weave plugins on the same install share one seat). When full, activating on a new install replaces the least recently used device.",
					epubReader: "Weave Reader",
					weaveReview: "Weave Review",
					licenseSource: "License source",
					relatedProduct: "Related product",
					sharedLicense: "Shared license",
					sharedLicenseCount: "Shared licenses",
					sharedLicenseFrom: "Shared license (from {product})",
					sponsorNickname: "Sponsor nickname",
					saveCode: "Save activation code",
					resetLicense: "Remove activation",
					verifyLicense: "Re-verify",
					revalidating: "Verifying…",
					verificationPending: "Confirming license",
					verificationFailed: "Cloud verification failed",
					verificationPendingMessage:
						"Confirming the license with the cloud. Premium is unavailable until confirmation succeeds.",
					networkIssue:
						"Network error — cloud verification is unavailable. Premium may still work in the offline window; restore your network and tap Re-verify.",
					deviceIssue:
						"The cloud did not confirm this install (it may have been replaced by another device). Reconnect and reactivate, or tap Re-verify.",
					incompleteIssue:
						"The local license record is incomplete (for example a missing bound email or entitlement). Please reactivate.",
					genericIssue:
						"A local activation record exists, but premium is still locked: cloud confirmation failed ({detail}). Tap Re-verify or reactivate.",
					genericIssueFallback:
						"A local activation record exists, but premium is still locked: cloud confirmation failed. Check your network and tap Re-verify, or reactivate.",
					offlineGraceBadge: "Available offline",
					offlineGraceMessage:
						"You are available offline: the cloud is temporarily unreachable, but premium features remain usable. About {days} day(s) left; restore your network and tap Re-verify to sync.",
					offlineGraceMessageLessThanOneDay:
						"You are available offline: the cloud is temporarily unreachable, but premium features remain usable. Offline availability expires within 1 day; restore your network and tap Re-verify soon.",
				},
				notices: {
					resetConfirm:
						"Remove the current Weave Incremental Reading activation?",
					resetConfirmTitle: "Confirm remove activation",
					resetSuccess:
						"Weave Incremental Reading activation removed; this plugin is now inactive",
					inheritedDisabled:
						"Weave Review shared license inheritance has been turned off; this plugin is now inactive.",
					standaloneDescription:
						"Supports a standalone Weave Incremental Reading activation code, and can inherit an active premium license from Weave Review. Advanced support is not sold separately; a series activation code also unlocks it.",
					verifyAction: "Re-verify",
					verifyFailed: "Re-verification failed. Please try again later.",
					verifyFailedWithReason: "Re-verification failed: {reason}",
					verifySuccess: "Cloud license confirmed; premium features restored",
					revalidateStillFailed:
						"Cloud license still not confirmed. Check your network or reactivate.",
					noRecord: "No activation record to remove",
					noSavableCode: "No savable activation code for the current license",
					codeCopied: "Activation code copied to the clipboard — keep it safe",
					codeCopyFailed: "Could not copy the activation code. Please try again.",
					removeAbnormal:
						"Activation still looks active after removal. Please try again later.",
					removeFailed: "Failed to remove activation. Please try again later.",
					expiredNotice: "Weave Incremental Reading license invalid: {reason}",
					openSettingsAction: "Open settings",
					validationFailedShort: "Verification failed",
				},
			},
		},
	},
};
