/*!
 * xyzstudio 公共脚本（assets/common.js）
 * ---------------------------------------------------------------------------
 * 全局命名空间：XYZ。无第三方依赖，不包含任何工具业务逻辑。
 * 提供：i18n 初始化/切换、语言读写、金额格式化、工具注册表。
 * ---------------------------------------------------------------------------
 */
(function (global) {
    'use strict';

    var DEFAULT_STORAGE_KEY = 'xyzstudioLang';
    var DEFAULT_TOGGLE_ID = 'langToggle';

    // 共享语言状态：由 XYZ.getLang / XYZ.setLang / XYZ.initI18n 共同维护
    var state = {
        lang: null,
        storageKey: DEFAULT_STORAGE_KEY,
        controller: null
    };

    // 将任意输入归一化为支持的语言代码，非中文一律视为英文
    function normalizeLang(lang) {
        return lang === 'zh' ? 'zh' : 'en';
    }

    // 安全读取 localStorage，隐私模式或禁用存储时返回 null
    function readStorage(key) {
        try {
            return global.localStorage.getItem(key);
        } catch (error) {
            return null;
        }
    }

    // 安全写入 localStorage，失败时静默降级
    function writeStorage(key, value) {
        try {
            global.localStorage.setItem(key, value);
        } catch (error) {
            // 隐私模式下无法写入本地存储
        }
    }

    // 按浏览器语言推断：中文环境返回 'zh'，其余返回 'en'
    function detectBrowserLang() {
        var nav = global.navigator || {};
        var browserLang = ((nav.languages && nav.languages[0]) || nav.language || 'en').toLowerCase();
        return browserLang.indexOf('zh') === 0 ? 'zh' : 'en';
    }

    // 无 Intl 时的降级实现：固定小数位 + 千分位逗号
    function fallbackNumberFormat(value, digits) {
        var parts = value.toFixed(digits).split('.');
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        return parts.join('.');
    }

    var XYZ = {};

    /**
     * 获取当前语言。
     * 参数：无
     * 返回：'zh' | 'en'。优先级为内存状态 > localStorage > 浏览器语言 > 英文。
     */
    XYZ.getLang = function () {
        if (state.lang) return state.lang;

        var saved = readStorage(state.storageKey);
        state.lang = (saved === 'zh' || saved === 'en') ? saved : detectBrowserLang();
        return state.lang;
    };

    /**
     * 设置并持久化当前语言。
     * 参数：lang（'zh' | 'en'，其他值回退为 'en'）
     * 返回：生效后的语言代码 'zh' | 'en'。若已初始化 i18n，会同步刷新页面文案。
     */
    XYZ.setLang = function (lang) {
        var next = normalizeLang(lang);
        state.lang = next;
        writeStorage(state.storageKey, next);

        if (state.controller) {
            state.controller.applyLanguage(next, false);
        }
        return next;
    };

    /**
     * 千分位金额格式化，并附带货币代码。
     * 参数：
     *   amount   - number，金额
     *   currency - string，货币代码，默认 'USD'
     *   locale   - string，Intl 区域，默认按当前语言（zh-CN / en-US）
     * 返回：string，例如 '1,234.50 USD'；极小金额会自动增加小数位（最多 6 位）。
     */
    XYZ.formatMoney = function (amount, currency, locale) {
        var value = Number(amount);
        if (!isFinite(value)) value = 0;

        var code = String(currency || 'USD').toUpperCase();
        var loc = locale || (XYZ.getLang() === 'zh' ? 'zh-CN' : 'en-US');
        var abs = Math.abs(value);
        var digits = abs !== 0 && abs < 0.01 ? 6 : (abs !== 0 && abs < 1 ? 4 : 2);
        var formatted;

        try {
            formatted = new Intl.NumberFormat(loc, {
                minimumFractionDigits: digits,
                maximumFractionDigits: digits
            }).format(value);
        } catch (error) {
            formatted = fallbackNumberFormat(value, digits);
        }

        return formatted + ' ' + code;
    };

    /**
     * 工具注册表。每个工具记录包含：
     *   id / nameEn / nameZh / descriptionEn / descriptionZh / url / accent / icon
     * 供首页与公共导航复用；新增工具时在数组末尾追加即可。
     */
    XYZ.TOOLS = [
        {
            id: 'token-calculator',
            nameEn: 'LLM Token Cost Calculator',
            nameZh: '大模型 Token 成本计算器',
            descriptionEn: 'Count tokens and estimate API costs across major LLMs.',
            descriptionZh: '统计主流大模型的 Token 数量并估算 API 成本。',
            url: './token-calculator/index.html',
            accent: '#3b82f6',
            icon: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>'
        },
        {
            id: 'purchasing-power',
            nameEn: 'City Cost & Purchasing Power Calculator',
            nameZh: '城市生活成本与购买力对比',
            descriptionEn: 'Compare living costs, equivalent salary and monthly surplus between two cities — for relocation, expat assignments and remote work.',
            descriptionZh: '对比双城生活成本、等值收入与月结余，适用于迁居、外派与远程工作。',
            url: './purchasing-power/index.html',
            accent: '#f59e0b',
            icon: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v18M5 21h14M6 7h12M6 7l-3 6a3 3 0 006 0L6 7zM18 7l3 6a3 3 0 01-6 0l3-6z"/></svg>'
        }
    ];

    /**
     * 初始化国际化：绑定 [data-i18n]、[data-i18n-placeholder] 与语言切换按钮。
     * 参数：options 对象
     *   dict       - { en: {...}, zh: {...} } 词典；缺失的键回退英文，再缺失则回退键名
     *   storageKey - string，localStorage 键名，默认 'xyzstudioLang'
     *   toggleId   - string，语言切换容器 id，默认 'langToggle'
     * 返回：{ applyLanguage, getLang, setLang }
     *   applyLanguage(lang, persist) - 应用语言，persist 为 true 时写入 localStorage
     *   getLang()                    - 读取当前语言
     *   setLang(lang)                - 设置并持久化语言
     */
    XYZ.initI18n = function (options) {
        var opts = options || {};
        var dict = opts.dict || {};
        var enDict = dict.en || {};
        var storageKey = opts.storageKey || DEFAULT_STORAGE_KEY;
        var toggleId = opts.toggleId || DEFAULT_TOGGLE_ID;

        state.storageKey = storageKey;

        // 优先级：localStorage 手动记录 > 浏览器语言 > 英文
        var saved = readStorage(storageKey);
        var manualLang = (saved === 'zh' || saved === 'en') ? saved : null;
        var initialLang = manualLang || detectBrowserLang();
        state.lang = initialLang;

        // 首次访问按浏览器语言识别，并写入本地存储
        if (!manualLang) {
            writeStorage(storageKey, initialLang);
        }

        // 词典查找：当前语言 > 英文 > 键名本身
        function translate(key) {
            var currentDict = dict[state.lang] || {};
            if (currentDict[key] !== undefined) return currentDict[key];
            if (enDict[key] !== undefined) return enDict[key];
            return key;
        }

        // 同步语言切换按钮的激活态与无障碍属性
        function syncToggle(toggle) {
            if (!toggle) return;

            var options = toggle.querySelectorAll('[data-lang]');
            for (var i = 0; i < options.length; i++) {
                var option = options[i];
                var isActive = option.getAttribute('data-lang') === state.lang;
                option.classList.toggle('bg-primary', isActive);
                option.classList.toggle('text-white', isActive);
                option.classList.toggle('bg-transparent', !isActive);
                option.classList.toggle('text-gray-400', !isActive);
                option.setAttribute('aria-pressed', String(isActive));
            }

            toggle.setAttribute('aria-label', state.lang === 'en' ? 'Language: English' : '语言：中文');
        }

        // 应用语言：刷新所有静态文案与占位符，不触碰业务数据
        function applyLanguage(lang, persist) {
            state.lang = normalizeLang(lang);

            if (persist) {
                writeStorage(storageKey, state.lang);
            }

            document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';

            var pageTitle = translate('pageTitle');
            if (pageTitle !== 'pageTitle') {
                document.title = pageTitle;
            }

            var nodes = document.querySelectorAll('[data-i18n]');
            for (var i = 0; i < nodes.length; i++) {
                nodes[i].textContent = translate(nodes[i].getAttribute('data-i18n'));
            }

            var placeholders = document.querySelectorAll('[data-i18n-placeholder]');
            for (var j = 0; j < placeholders.length; j++) {
                placeholders[j].setAttribute(
                    'placeholder',
                    translate(placeholders[j].getAttribute('data-i18n-placeholder'))
                );
            }

            syncToggle(document.getElementById(toggleId));
            return state.lang;
        }

        var controller = {
            applyLanguage: applyLanguage,
            getLang: function () {
                return XYZ.getLang();
            },
            setLang: function (lang) {
                return XYZ.setLang(lang);
            }
        };

        state.controller = controller;

        // DOM 就绪后再应用语言并绑定切换事件
        function start() {
            // 使用最新语言状态，避免 DOM 就绪前调用 setLang 被初始值覆盖
            applyLanguage(state.lang, false);

            var toggle = document.getElementById(toggleId);
            if (!toggle) return;

            toggle.addEventListener('click', function (event) {
                var target = event.target;
                var option = target && target.closest ? target.closest('[data-lang]') : null;
                if (!option) return;

                var nextLang = normalizeLang(option.getAttribute('data-lang'));
                if (nextLang === state.lang) return;
                applyLanguage(nextLang, true);
            });
        }

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', start, { once: true });
        } else {
            start();
        }

        return controller;
    };

    global.XYZ = XYZ;
})(window);
