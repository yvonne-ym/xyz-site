/**
 * purchasing-power/js/app.js
 *
 * 表单状态采集、流程分流、输入校验，以及 NOMAD_ENGINE 结果的展示。
 * 所有结果数值来自 window.NOMAD_ENGINE.compare / getBudget；本文件只负责格式化与 DOM。
 */
(function () {
    'use strict';

    const state = {
        fromId: '',
        income: '',
        currency: 'USD',
        savings: '',
        household: 'single',
        toId: '',
        tier: 'balanced',
        housing: 'local',
        rentOverrideTarget: null
    };

    // 便于在控制台检查当前表单状态
    window.NOMAD_FORM_STATE = state;

    let els = null;
    let allCities = [];
    let lastLang = 'en';
    let lastResult = null;
    let lastState = null;
    let lastErrorKey = null;
    let rankMode = 'income';
    let rankBudget = '';
    let shareFeedbackTimer = null;
    const warnedSources = {};
    const HOUSEHOLDS = ['single', 'couple', 'family'];
    const TIERS = ['budget', 'balanced', 'comfort', 'luxury'];
    const HOUSINGS = ['local', 'expat'];

    function t(key) {
        const dict = window.NOMAD_DICT || {};
        const table = dict[getLang()] || dict.en || {};
        const fallback = (dict.en || {})[key];
        return table[key] != null ? table[key] : (fallback != null ? fallback : '');
    }

    function getLang() {
        if (window.XYZ && typeof window.XYZ.getLang === 'function') {
            return window.XYZ.getLang();
        }
        return 'en';
    }

    function getLocale() {
        return getLang() === 'zh' ? 'zh-CN' : 'en-US';
    }

    function isChinaCity(city) {
        return !!(city && city.visa && city.visa.grayArea === true);
    }

    function cityName(city) {
        if (!city) return '';
        return getLang() === 'zh' ? city.nameZh : city.nameEn;
    }

    function findCity(id) {
        return allCities.find(function (city) {
            return city.id === id;
        });
    }

    let fxByCurrency = null;

    // 币种 → fxToUsd：与引擎一致，同币种取首个城市。
    function currencyFx(code) {
        if (!fxByCurrency) {
            fxByCurrency = { USD: 1 };
            allCities.forEach(function (city) {
                if (!city || !city.currency) return;
                if (Object.prototype.hasOwnProperty.call(fxByCurrency, city.currency)) return;
                if (Number.isFinite(city.fxToUsd) && city.fxToUsd > 0) {
                    fxByCurrency[city.currency] = city.fxToUsd;
                }
            });
        }
        return fxByCurrency[code];
    }

    // USD → 所选展示币种：amountUsd ÷ fxToUsd(dispCur)；无法换算返回 null。
    function usdToDisp(amountUsd, dispCur) {
        if (!Number.isFinite(amountUsd)) return null;
        const fx = currencyFx(dispCur);
        if (!Number.isFinite(fx) || fx <= 0) return null;
        return amountUsd / fx;
    }

    // 副行：与本币相同或无法换算时隐藏，不重复显示。
    function subLine(amountUsd, localCurrency, key, dispCur) {
        if (!dispCur || dispCur === localCurrency) return { key: null, text: '' };
        const amount = usdToDisp(amountUsd, dispCur);
        if (!Number.isFinite(amount)) return { key: null, text: '' };
        return { key: key, text: money(amount, dispCur) };
    }

    function money(amount, currency) {
        if (!Number.isFinite(amount)) return '—';
        if (window.XYZ && typeof window.XYZ.formatMoney === 'function') {
            try {
                return window.XYZ.formatMoney(amount, currency, getLocale());
            } catch (error) {
                // 回退到本地千分位
            }
        }
        try {
            return Number(amount).toLocaleString(getLocale(), {
                maximumFractionDigits: 2
            }) + ' ' + currency;
        } catch (error) {
            return String(amount) + ' ' + currency;
        }
    }

    function percent(value) {
        return Number.isFinite(value) ? (value * 100).toFixed(1) + '%' : '—';
    }

    function ratio(value) {
        return Number.isFinite(value) ? value.toFixed(2) : '—';
    }

    function monthsText(value) {
        if (!Number.isFinite(value)) return '—';
        const rounded = Math.round(value * 10) / 10;
        const number = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
        return number + (getLang() === 'zh' ? ' 个月' : ' months');
    }

    function inputNumber(value) {
        return Number.isFinite(value) ? String(Math.round(value * 100) / 100) : '';
    }

    function escapeHtml(value) {
        return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
            return {
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            }[char];
        });
    }

    function populateCitySelect(select, cities, selectedId) {
        select.innerHTML = '';
        const placeholder = document.createElement('option');
        placeholder.value = '';
        placeholder.textContent = '—';
        select.appendChild(placeholder);

        cities.forEach(function (city) {
            const option = document.createElement('option');
            option.value = city.id;
            option.textContent = cityName(city);
            select.appendChild(option);
        });

        const valid = cities.some(function (city) {
            return city.id === selectedId;
        });
        select.value = valid ? selectedId : '';
        return select.value;
    }

    // USD 固定在最前，其余币种从城市数据提取去重后按代码排序。
    function availableCurrencies() {
        const seen = { USD: true };
        allCities.forEach(function (city) {
            if (city && city.currency) seen[city.currency] = true;
        });
        return Object.keys(seen).sort(function (a, b) {
            if (a === 'USD') return -1;
            if (b === 'USD') return 1;
            return a < b ? -1 : (a > b ? 1 : 0);
        });
    }

    function updateCurrencyOptions(autoSelectLocal) {
        const fromCity = findCity(state.fromId);
        const localCurrency = fromCity && fromCity.currency ? fromCity.currency : null;
        const options = availableCurrencies();

        // 选择来源城时带入本币；清空来源城回到 USD。手动选择在下次换城市前保留。
        if (autoSelectLocal) {
            state.currency = localCurrency || 'USD';
        } else if (options.indexOf(state.currency) === -1) {
            state.currency = 'USD';
        }

        els.currency.innerHTML = '';
        options.forEach(function (code) {
            const option = document.createElement('option');
            option.value = code;
            option.textContent = code;
            els.currency.appendChild(option);
        });
        els.currency.value = state.currency;
    }

    function rebuildCityOptions() {
        state.fromId = populateCitySelect(els.from, allCities, state.fromId);
        state.toId = populateCitySelect(els.to, allCities, state.toId);
    }

    function clearErrors() {
        els.cityError.hidden = true;
        els.incomeError.hidden = true;
    }

    function syncSelectsFromState() {
        els.household.value = state.household;
        els.tier.value = state.tier;
        els.housing.value = state.housing;
        if (els.currency.querySelector('option[value="' + state.currency + '"]')) {
            els.currency.value = state.currency;
        }
    }

    function snapshotState() {
        return {
            fromId: state.fromId,
            income: state.income,
            currency: state.currency,
            savings: state.savings,
            household: state.household,
            toId: state.toId,
            tier: state.tier,
            housing: state.housing,
            rentOverrideTarget: state.rentOverrideTarget
        };
    }

    function parseNonNegativeParam(raw) {
        if (raw === null) return null;
        const text = String(raw).trim();
        if (text === '') return null;
        const value = Number(text);
        return Number.isFinite(value) && value >= 0 ? value : null;
    }

    // 解析分享参数并按白名单回填；非法/缺失项直接丢弃，回退默认值。
    function applyShareParams() {
        let params;
        try {
            params = new URLSearchParams(window.location.search || '');
        } catch (error) {
            return false;
        }

        const fromId = params.get('from');
        if (fromId && findCity(fromId)) state.fromId = fromId;

        const toId = params.get('to');
        if (toId && findCity(toId)) state.toId = toId;

        const income = parseNonNegativeParam(params.get('income'));
        if (income !== null) state.income = String(income);

        const savings = parseNonNegativeParam(params.get('savings'));
        if (savings !== null) state.savings = String(savings);

        const rentOverride = parseNonNegativeParam(params.get('rentOverride'));
        if (rentOverride !== null && rentOverride > 0 && state.toId) {
            state.rentOverrideTarget = rentOverride;
        }

        const household = params.get('household');
        if (HOUSEHOLDS.indexOf(household) !== -1) state.household = household;

        const tier = params.get('tier');
        if (TIERS.indexOf(tier) !== -1) state.tier = tier;

        const housing = params.get('housing');
        if (HOUSINGS.indexOf(housing) !== -1) state.housing = housing;

        const currency = params.get('currency');
        const currencyOptions = availableCurrencies();
        if (currency && currencyOptions.indexOf(currency) !== -1) {
            state.currency = currency;
        } else {
            const fromCity = findCity(state.fromId);
            state.currency = fromCity ? fromCity.currency : 'USD';
        }

        const incomeValue = Number(state.income);
        return !!state.toId && Number.isFinite(incomeValue) && incomeValue > 0;
    }

    function errorKeyFor(code) {
        if (code === 'invalid_income') return 'errIncome';
        if (code === 'invalid_currency') return 'errCurrency';
        if (code === 'city_not_found') return 'errSameCity';
        return 'errorGeneric';
    }

    function refreshI18n() {
        if (window.NOMAD_I18N && typeof window.NOMAD_I18N.applyLanguage === 'function') {
            window.NOMAD_I18N.applyLanguage(getLang(), false);
        }
    }

    function setMetaContent(selector, value) {
        if (!value) return;
        const node = document.querySelector(selector);
        if (node) node.setAttribute('content', value);
    }

    // Meta 跟随当前语言：标题、描述、关键词、OG 与 Twitter。
    function syncSeo() {
        const title = t('pageTitle');
        if (title) document.title = title;
        const description = t('metaDescription');
        const keywords = t('metaKeywords');
        setMetaContent('meta[name="description"]', description);
        setMetaContent('meta[name="keywords"]', keywords);
        setMetaContent('meta[property="og:title"]', title);
        setMetaContent('meta[property="og:description"]', description);
        setMetaContent('meta[property="og:locale"]', getLang() === 'zh' ? 'zh_CN' : 'en_US');
        setMetaContent('meta[name="twitter:title"]', title);
        setMetaContent('meta[name="twitter:description"]', description);
    }

    // FAQPage Schema：仅输出与可见 FAQ 一致的问题与答案。
    function buildFaqSchema() {
        const script = document.getElementById('faqSchema');
        if (!script) return;
        const base = 'https://xyzstudio.cc/purchasing-power/index.html';
        const mainEntity = [];
        for (let index = 1; index <= 6; index += 1) {
            const question = t('faqQ' + index);
            const answer = t('faqA' + index);
            if (!question || !answer) continue;
            mainEntity.push({
                '@type': 'Question',
                'name': question,
                'url': base + '#faq-' + index,
                'acceptedAnswer': {
                    '@type': 'Answer',
                    'text': answer
                }
            });
        }
        script.textContent = JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            'mainEntity': mainEntity
        });
    }

    function isGrayTag(tag) {
        const text = String(tag == null ? '' : tag).toLowerCase();
        return text.indexOf('visa gray area') !== -1 ||
            String(tag == null ? '' : tag).indexOf('签证灰色地带') !== -1;
    }

    function renderEmpty() {
        if (!els || !els.resultArea) return;
        els.resultArea.innerHTML = '<p class="text-sm" style="color: var(--text-2);" data-i18n="resultPlaceholder">Results will appear here after calculation.</p>';
        refreshI18n();
    }

    function clearCachedResult() {
        lastResult = null;
        lastState = null;
        lastErrorKey = null;
        renderEmpty();
    }

    function updateHousingHint() {
        const localHint = document.getElementById('housingLocalHint');
        const expatHint = document.getElementById('housingExpatHint');
        if (!localHint || !expatHint) return;
        const isExpat = state.housing === 'expat';
        localHint.hidden = isExpat;
        expatHint.hidden = !isExpat;
    }

    function metricCard(card) {
        const valueColor = card.negative ? 'var(--text-2)' : 'var(--text-1)';
        return '<div class="xyz-card">' +
            '<p class="text-sm" style="color: var(--text-2);" data-i18n="' + card.labelKey + '">' + card.labelEn + '</p>' +
            '<p class="nomad-meta mt-1 leading-relaxed" data-i18n="' + card.descKey + '">' + card.descEn + '</p>' +
            '<p class="mt-3 text-xl font-semibold" style="color: ' + valueColor + ';" data-result="' + card.valueKey + '">' + card.valueText + '</p>' +
            (card.subKey
                ? '<p class="nomad-meta mt-1" data-result="' + card.subKey + '">' + card.subText + '</p>'
                : '') +
            (card.hintKey
                ? '<p class="nomad-meta mt-2 leading-relaxed" data-i18n="' + card.hintKey + '">' + card.hintText + '</p>'
                : '') +
            '</div>';
    }

    function rowHtml(labelKey, labelEn, amount, currency) {
        return '<div class="flex items-center justify-between gap-3 py-2" style="border-bottom: 1px solid var(--border);">' +
            '<span class="text-sm" style="color: var(--text-2);" data-i18n="' + labelKey + '">' + labelEn + '</span>' +
            '<span class="text-sm font-medium text-right" style="color: var(--text-1);">' + money(amount, currency) + '</span>' +
            '</div>';
    }

    // 保险行带口径小字：只含商业医疗/旅行保险，不含当地社保。
    function insuranceRow(amount, currency) {
        return '<div class="py-2" style="border-bottom: 1px solid var(--border);">' +
            '<div class="flex items-center justify-between gap-3">' +
            '<span class="text-sm" style="color: var(--text-2);" data-i18n="insuranceLabel">Medical insurance</span>' +
            '<span class="text-sm font-medium text-right" style="color: var(--text-1);">' + money(amount, currency) + '</span>' +
            '</div>' +
            '<p class="nomad-meta mt-1 leading-relaxed" data-i18n="insuranceNote">Commercial medical/travel insurance, excluding local social security.</p>' +
            '</div>';
    }

    function targetRentRow(value) {
        return '<div class="flex flex-wrap items-center justify-between gap-3 py-2" style="border-bottom: 1px solid var(--border);">' +
            '<span class="text-sm" style="color: var(--text-2);" data-i18n="rent">Rent</span>' +
            '<div class="flex flex-wrap items-center justify-end gap-2">' +
            '<label for="targetRentInput" class="sr-only" data-i18n="editRent">Edit rent</label>' +
            '<input id="targetRentInput" type="number" inputmode="decimal" min="0" step="0.01" class="xyz-input" style="width: 7.5rem; text-align: right;" value="' + inputNumber(value) + '">' +
            '<button type="button" id="resetRentBtn" class="nomad-meta underline" data-i18n="resetRent">Reset rent</button>' +
            '</div></div>';
    }

    function budgetPanel(city, budget, totalUsd, dispCur, isTarget) {
        const items = budget.items;
        let rows = isTarget
            ? targetRentRow(items.rent)
            : rowHtml('rent', 'Rent', items.rent, budget.currency);
        rows += rowHtml('coworking', 'Coworking', items.coworking, budget.currency);
        rows += rowHtml('food', 'Food', items.food, budget.currency);
        rows += rowHtml('transport', 'Transport', items.transport, budget.currency);
        rows += rowHtml('utilitiesInternet', 'Utilities + Internet', items.utilitiesInternet, budget.currency);
        rows += rowHtml('leisure', 'Leisure', items.leisure, budget.currency);
        rows += insuranceRow(items.insurance, budget.currency);
        rows += rowHtml('visaAmortized', 'Visa amort.', items.visaAmortized, budget.currency);

        const totalPrefix = isTarget ? 'target' : 'source';
        const totalLocalAttr = ' data-result="' + totalPrefix + '-total-local"';
        const totalSub = subLine(totalUsd, budget.currency, totalPrefix + '-total-disp', dispCur);

        return '<div class="xyz-card">' +
            '<div class="flex items-baseline justify-between gap-3">' +
            '<h4 class="text-base font-semibold" style="color: var(--text-1);">' + escapeHtml(cityName(city)) + '</h4>' +
            '<span class="nomad-meta">' + escapeHtml(budget.currency) + '</span>' +
            '</div>' +
            '<div class="mt-3">' + rows + '</div>' +
            '<div class="mt-3 flex items-center justify-between gap-3">' +
            '<span class="text-sm font-semibold" style="color: var(--text-1);" data-i18n="total">Total</span>' +
            '<span class="text-right">' +
            '<span class="block text-sm font-semibold" style="color: var(--text-1);"' + totalLocalAttr + '>' + money(budget.total, budget.currency) + '</span>' +
            (totalSub.key
                ? '<span class="nomad-meta block" data-result="' + totalSub.key + '">' + totalSub.text + '</span>'
                : '') +
            '</span></div></div>';
    }

    function cityCard(city, showVisa, dispCur) {
        if (!city) return '';
        const lang = getLang();
        const name = cityName(city);
        const country = lang === 'zh' ? city.countryZh : city.countryEn;
        const rawTags = (lang === 'zh' ? city.tagsZh : city.tagsEn) || [];
        const tags = rawTags.filter(function (tag) {
            return !isGrayTag(tag);
        });
        const rawNote = city.visa
            ? (lang === 'zh' ? city.visa.noteZh : city.visa.noteEn)
            : '';
        const hasNote = rawNote && String(rawNote).trim() !== '';
        const noteHtml = hasNote
            ? escapeHtml(rawNote)
            : '<span data-i18n="visaNoteFallback">Work or residence requirements depend on your nationality; check official embassy or immigration rules.</span>';
        const showGray = showVisa && isChinaCity(city);
        const updatedAt = city.updatedAt || '';
        const sources = Array.isArray(city.sources)
            ? city.sources.filter(function (source) {
                return typeof source === 'string' && source.trim() !== '';
            })
            : [];
        if (sources.length === 0 && !warnedSources[city.id]) {
            warnedSources[city.id] = true;
            console.warn('[NOMAD_DATA] city "' + city.id + '" has no sources; showing placeholder.');
        }
        const sourcesBody = sources.length
            ? sources.map(function (source) {
                return '<li>' + escapeHtml(source) + '</li>';
            }).join('')
            : '<li data-i18n="dataSourcesFallback">No public sources listed; values are estimates.</li>';
        // 城市卡只保留一行弱文字：本城快照月份 + 可折叠来源。
        const sourcesHtml = '<details class="nomad-meta mt-3">' +
            '<summary class="cursor-pointer nomad-meta">' +
            '<span data-i18n="dataSnapshot">Data snapshot</span> ' + escapeHtml(updatedAt || '—') +
            ' · <span data-i18n="dataSources">Data sources</span>' +
            '</summary>' +
            '<ul class="nomad-meta mt-2 list-disc space-y-1 pl-4">' + sourcesBody + '</ul>' +
            '</details>';

        // 收入中位数：字段为空或 0 时整行不渲染。
        const medianLocal = city.medianNetIncomeLocal;
        const hasMedian = typeof medianLocal === 'number' &&
            Number.isFinite(medianLocal) && medianLocal > 0;
        const medianUsd = hasMedian && Number.isFinite(city.fxToUsd)
            ? medianLocal * city.fxToUsd
            : null;
        const medianSub = hasMedian && Number.isFinite(medianUsd)
            ? subLine(medianUsd, city.currency, null, dispCur)
            : { key: null, text: '' };
        const medianHtml = hasMedian
            ? '<p class="mt-2 text-sm" style="color: var(--text-2);">' +
              '<span data-i18n="medianIncome">Local median income</span>: ' +
              money(medianLocal, city.currency) +
              (medianSub.text
                  ? ' <span class="nomad-meta">(' + medianSub.text + ')</span>'
                  : '') +
              '</p>'
            : '';

        return '<div class="xyz-card">' +
            '<div class="flex flex-wrap items-baseline justify-between gap-2">' +
            '<h4 class="text-base font-semibold" style="color: var(--text-1);">' + escapeHtml(name) + '</h4>' +
            '<span class="nomad-meta">' + escapeHtml(country) + '</span>' +
            '</div>' +
            '<p class="mt-3 text-sm" style="color: var(--text-2);"><span data-i18n="internet">Internet</span>: ' + escapeHtml(city.internetMbps) + ' Mbps</p>' +
            medianHtml +
            '<div class="mt-3 flex flex-wrap gap-2">' + tags.map(function (tag) {
                return '<span class="rounded-full border px-2 py-0.5 text-xs" style="border-color: var(--border); color: var(--text-2);">' + escapeHtml(tag) + '</span>';
            }).join('') + '</div>' +
            (showGray
                ? '<div class="mt-3"><span class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs" style="border-color: rgba(148, 163, 184, 0.3); color: var(--text-2);">⚠ <span data-i18n="visaGrayArea">Visa gray area</span></span></div>'
                : '') +
            (showVisa
                ? '<div class="mt-4">' +
                  '<p class="nomad-meta font-medium" data-i18n="visaNote">Visa note</p>' +
                  '<p class="nomad-meta mt-1 leading-relaxed">' + noteHtml + '</p>' +
                  '</div>'
                : '') +
            sourcesHtml +
            '</div>';
    }

    // 结果底部方法论：不重复月份，只保留来源说明与预留锚点。
    function provenanceHtml() {
        const linkWord = getLang() === 'zh' ? '方法论' : 'methodology';
        const link = '<a href="#nomad-methodology" class="underline" style="color: inherit;">' + linkWord + '</a>';
        const note = t('methodologyAnchor').replace('{link}', link);
        return '<p id="dataProvenance" class="nomad-meta mt-6 leading-relaxed">' + note + '</p>';
    }

    // 双口径结论：比较折算收入 S_t 与同等生活所需 S_eq_t。
    function dualVerdictText(result) {
        const need = result.pppEquivalentTargetLocal;
        if (!Number.isFinite(need)) return t('needSourceCityHint');
        return t(result.fxSalaryTargetLocal >= need ? 'verdictSurplus' : 'verdictGap');
    }

    // 顶部一句话结论：来源城 → 目的城，迁居后更宽裕/更紧张 + 月结余。
    function headlineText(result) {
        const targetCity = findCity(result.target.id);
        if (!targetCity) return '';
        const sourceCity = result.source ? findCity(result.source.id) : null;
        const fromName = sourceCity ? cityName(sourceCity) : t('yourSituation');
        const direction = result.monthlySurplusTargetLocal >= 0
            ? t('headlineWider')
            : t('headlineTighter');
        return t('headlineVerdict')
            .replace('{from}', fromName)
            .replace('{to}', cityName(targetCity))
            .replace('{direction}', direction)
            .replace('{amount}', money(result.monthlySurplusTargetLocal, result.target.currency));
    }

    // 参考汇率展示：1 srcCur = rate tgtCur。
    function fxRateText(rate) {
        if (!Number.isFinite(rate) || rate <= 0) return '';
        if (rate >= 100) return rate.toFixed(2);
        if (rate >= 1) return rate.toFixed(4);
        return rate.toFixed(6);
    }

    // 参考汇率胶囊：独立于 meta 文字行。
    function fxChip(fx) {
        if (!fx || !Number.isFinite(fx.rate) || fx.rate <= 0 || !fx.srcCur || !fx.tgtCur) return '';
        const pair = t('fxPair')
            .replace('{src}', fx.srcCur)
            .replace('{rate}', fxRateText(fx.rate))
            .replace('{tgt}', fx.tgtCur);
        return '<span id="fxChip" class="nomad-chip">' +
            escapeHtml(pair) + ' · ' + escapeHtml(t('fxStatic')) +
            '</span>';
    }

    // 结果区唯一快照行：成本与汇率同月时合并，避免重复月份。
    function snapshotHeader(city, fx) {
        const costSnapshot = city.updatedAt || '';
        const fxSnapshot = fx && fx.snapshot ? fx.snapshot : '';
        let label;
        if (costSnapshot && fxSnapshot && costSnapshot === fxSnapshot) {
            label = t('metaSnapshotBoth').replace('{month}', costSnapshot);
        } else {
            const parts = [];
            if (costSnapshot) parts.push(t('snapshotLabel') + ' ' + costSnapshot);
            if (fxSnapshot) parts.push(t('fxSnapshot') + ' ' + fxSnapshot);
            label = parts.join(' · ') || (t('snapshotLabel') + ' —');
        }
        return '<p id="snapshotHeader" class="nomad-meta mt-2 flex items-center gap-2 font-semibold">' +
            '<svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg>' +
            '<span>' + escapeHtml(label) + '</span></p>';
    }

    function buildShareUrl() {
        const params = new URLSearchParams();
        if (state.fromId) params.set('from', state.fromId);
        if (state.toId) params.set('to', state.toId);
        const income = Number(state.income);
        if (String(state.income).trim() !== '' && Number.isFinite(income) && income >= 0) {
            params.set('income', String(income));
        }
        if (state.currency) params.set('currency', state.currency);
        const savings = Number(state.savings);
        if (String(state.savings).trim() !== '' && Number.isFinite(savings) && savings >= 0) {
            params.set('savings', String(savings));
        }
        params.set('household', state.household);
        params.set('tier', state.tier);
        params.set('housing', state.housing);
        if (Number.isFinite(state.rentOverrideTarget) && state.rentOverrideTarget > 0) {
            params.set('rentOverride', String(state.rentOverrideTarget));
        }
        const url = new URL(window.location.href);
        url.search = params.toString();
        url.hash = '';
        return url.toString();
    }

    function legacyCopyText(text) {
        return new Promise(function (resolve, reject) {
            const textarea = document.createElement('textarea');
            textarea.value = text;
            textarea.setAttribute('readonly', '');
            textarea.style.position = 'fixed';
            textarea.style.top = '-1000px';
            textarea.style.opacity = '0';
            document.body.appendChild(textarea);
            textarea.select();
            if (typeof textarea.setSelectionRange === 'function') {
                textarea.setSelectionRange(0, textarea.value.length);
            }
            let copied = false;
            try {
                copied = document.execCommand('copy');
            } catch (error) {
                copied = false;
            }
            document.body.removeChild(textarea);
            if (copied) resolve();
            else reject(new Error('copy_failed'));
        });
    }

    function copyShareText(text) {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            try {
                return navigator.clipboard.writeText(text).catch(function () {
                    return legacyCopyText(text);
                });
            } catch (error) {
                return legacyCopyText(text);
            }
        }
        return legacyCopyText(text);
    }

    function onShareLink() {
        const text = buildShareUrl();
        const status = els.resultArea.querySelector('#shareStatus');
        if (status) status.textContent = '';
        copyShareText(text).then(function () {
            const button = els.resultArea.querySelector('#shareLinkBtn');
            if (button) button.textContent = t('linkCopied') || 'Copied';
            if (shareFeedbackTimer) clearTimeout(shareFeedbackTimer);
            shareFeedbackTimer = setTimeout(function () {
                const current = els.resultArea.querySelector('#shareLinkBtn');
                if (current) current.textContent = t('shareLink') || 'Copy share link';
                shareFeedbackTimer = null;
            }, 2000);
        }).catch(function () {
            const current = els.resultArea.querySelector('#shareStatus');
            if (current) current.textContent = t('copyFailed') || 'Copy failed';
        });
    }

    // 中国城专项警示：仅跨境入境中国场景显示；来源城未选按入境处理，来源城为 CNY 视为国内迁居。
    function chinaAlertHtml(city, sourceCity) {
        const showChinaAlert = !!(city && city.visa && city.visa.grayArea) &&
            (!sourceCity || sourceCity.currency !== 'CNY');
        if (!showChinaAlert) return '';
        const items = ['chinaAlertVisa', 'chinaAlertTax', 'chinaAlertNetwork', 'chinaAlertOfficial'];
        return '<div id="chinaAlert" class="mt-6 rounded-xl border p-4" style="border-color: rgba(245, 158, 11, 0.35); background-color: rgba(245, 158, 11, 0.08);">' +
            '<h3 class="text-sm font-semibold" style="color: var(--text-1);" data-i18n="chinaAlertTitle">' +
            escapeHtml(t('chinaAlertTitle')) + '</h3>' +
            '<ul class="nomad-meta mt-2 list-disc space-y-1 pl-5">' +
            items.map(function (key) {
                return '<li data-i18n="' + key + '">' + escapeHtml(t(key)) + '</li>';
            }).join('') +
            '</ul></div>';
    }

    function setMethodologyOpen(open) {
        const body = document.getElementById('methodologyBody');
        const toggle = document.getElementById('methodologyToggle');
        const label = document.getElementById('methodologyToggleLabel');
        if (!body || !toggle) return;
        body.hidden = !open;
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (label) {
            const key = open ? 'collapsePanel' : 'expandPanel';
            label.setAttribute('data-i18n', key);
            label.textContent = t(key) || (open ? 'Collapse' : 'Expand');
        }
    }

    function onMethodologyToggle() {
        const toggle = document.getElementById('methodologyToggle');
        const open = !!(toggle && toggle.getAttribute('aria-expanded') === 'true');
        setMethodologyOpen(!open);
    }

    function onMethodologyLinkClick(event) {
        const target = event.target;
        if (!target || typeof target.closest !== 'function') return;
        const link = target.closest('a[href="#nomad-methodology"]');
        if (!link) return;
        event.preventDefault();
        setMethodologyOpen(true);
        const panel = document.getElementById('nomad-methodology');
        if (panel && typeof panel.scrollIntoView === 'function') {
            panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }

    // 本地币 + 所选币种双金额；相同时只显示一次。
    function moneyBoth(amountLocal, localCurrency, dispCur) {
        const parts = [money(amountLocal, localCurrency)];
        if (dispCur && dispCur !== localCurrency) {
            const amountUsd = amountLocal * currencyFx(localCurrency);
            const converted = usdToDisp(amountUsd, dispCur);
            if (Number.isFinite(converted)) parts.push(money(converted, dispCur));
        }
        return parts.join(' · ');
    }

    function countryName(city) {
        return getLang() === 'zh' ? city.countryZh : city.countryEn;
    }

    function selectedTargetBadge(city, viewState) {
        if (!city || city.id !== viewState.toId) return '';
        return '<span class="nomad-chip mt-1" style="padding: 0.1rem 0.5rem;">' +
            escapeHtml(t('selectedTarget')) + '</span>';
    }

    function rankIncomeHtml(viewState) {
        if (!window.NOMAD_ENGINE || typeof window.NOMAD_ENGINE.rankByIncome !== 'function') return '';
        const items = window.NOMAD_ENGINE.rankByIncome(viewState, allCities);
        if (!items.length) {
            return '<p class="nomad-meta">' + escapeHtml(t('noAffordable')) + '</p>';
        }
        return '<div class="space-y-2">' + items.map(function (item, index) {
            const city = findCity(item.cityId);
            if (!city) return '';
            const negative = item.surplusLocal < 0;
            return '<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border px-3 py-2"' +
                (city.id === viewState.toId
                    ? ' style="border-color: rgba(245, 158, 11, 0.35); background-color: rgba(245, 158, 11, 0.08);"'
                    : ' style="border-color: var(--border);"') + '>' +
                '<div class="flex min-w-0 items-start gap-3">' +
                '<span class="text-sm font-semibold" style="color: var(--text-2); width: 1.25rem;">' + (index + 1) + '</span>' +
                '<div class="min-w-0">' +
                '<p class="truncate text-sm font-medium" style="color: var(--text-1);">' +
                escapeHtml(cityName(city)) + ' <span class="nomad-meta">' + escapeHtml(countryName(city)) + '</span></p>' +
                selectedTargetBadge(city, viewState) +
                '</div></div>' +
                '<div class="flex flex-wrap items-center gap-x-4 gap-y-1">' +
                '<span class="text-right"><span class="nomad-meta block">' + escapeHtml(t('monthlyCost')) + '</span>' +
                '<span class="text-sm" style="color: var(--text-1);">' + money(item.costLocal, item.currency) + '</span></span>' +
                '<span class="text-right"><span class="nomad-meta block">' + escapeHtml(t('monthlySurplus')) + '</span>' +
                '<span class="text-sm" style="color: ' + (negative ? 'var(--text-2)' : 'var(--text-1)') + ';">' +
                money(item.surplusLocal, item.currency) + '</span></span>' +
                '<span class="text-right"><span class="nomad-meta block">' + escapeHtml(t('savingsRate')) + '</span>' +
                '<span class="text-sm" style="color: var(--text-1);">' + percent(item.savingsRate) + '</span></span>' +
                '</div></div>';
        }).join('') + '</div>';
    }

    function rankBudgetRows(items, viewState, over) {
        return items.map(function (item) {
            const city = findCity(item.cityId);
            if (!city) return '';
            const headroomNegative = item.headroomLocal < 0;
            return '<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border px-3 py-2"' +
                ' style="border-color: var(--border);' + (over ? ' opacity: 0.55;' : '') + '">' +
                '<div class="min-w-0">' +
                '<p class="truncate text-sm font-medium" style="color: var(--text-1);">' +
                escapeHtml(cityName(city)) + ' <span class="nomad-meta">' + escapeHtml(countryName(city)) + '</span></p>' +
                (over
                    ? '<span class="nomad-chip mt-1" style="padding: 0.1rem 0.5rem;">' + escapeHtml(t('overBudget')) + '</span>'
                    : '') +
                '</div>' +
                '<div class="flex flex-wrap items-center gap-x-4 gap-y-1">' +
                '<span class="text-right"><span class="nomad-meta block">' + escapeHtml(t('monthlyCost')) + '</span>' +
                '<span class="text-sm" style="color: var(--text-1);">' +
                moneyBoth(item.costLocal, item.currency, viewState.currency) + '</span></span>' +
                '<span class="text-right"><span class="nomad-meta block">' + escapeHtml(t('headroom')) + '</span>' +
                '<span class="text-sm" style="color: ' + (headroomNegative ? 'var(--text-2)' : 'var(--text-1)') + ';">' +
                moneyBoth(item.headroomLocal, item.currency, viewState.currency) + '</span></span>' +
                '</div></div>';
        }).join('');
    }

    function rankBudgetHtml(viewState) {
        const amount = Number(rankBudget);
        const currencyFxRate = currencyFx(viewState.currency);
        const budgetValid = String(rankBudget).trim() !== '' &&
            Number.isFinite(amount) && amount > 0 &&
            Number.isFinite(currencyFxRate) && currencyFxRate > 0;
        if (!budgetValid) {
            return '<p class="nomad-meta">' + escapeHtml(t('noAffordable')) + '</p>';
        }
        if (!window.NOMAD_ENGINE || typeof window.NOMAD_ENGINE.affordableByBudget !== 'function') return '';
        const result = window.NOMAD_ENGINE.affordableByBudget(
            amount * currencyFxRate,
            viewState,
            allCities
        );
        if (!result || result.error || !result.affordable) {
            return '<p class="nomad-meta">' + escapeHtml(t('noAffordable')) + '</p>';
        }
        let html = '';
        if (result.affordable.length) {
            html += '<p class="nomad-meta font-medium">' + escapeHtml(t('affordable')) + '</p>' +
                '<div class="mt-2 space-y-2">' + rankBudgetRows(result.affordable, viewState, false) + '</div>';
        } else {
            html += '<p class="nomad-meta">' + escapeHtml(t('noAffordable')) + '</p>';
        }
        if (result.overBudget.length) {
            html += '<p class="nomad-meta mt-4 font-medium">' + escapeHtml(t('overBudget')) + '</p>' +
                '<div class="mt-2 space-y-2">' + rankBudgetRows(result.overBudget, viewState, true) + '</div>';
        }
        return html;
    }

    function rankListHtml(viewState) {
        return rankMode === 'budget'
            ? rankBudgetHtml(viewState)
            : rankIncomeHtml(viewState);
    }

    function rankingSectionHtml(viewState) {
        const incomeActive = rankMode !== 'budget';
        const currency = viewState.currency || 'USD';
        const budgetLabel = t('budgetLabel').replace('{currency}', currency);
        return '<div class="flex flex-wrap items-center justify-between gap-3">' +
            '<h3 class="text-lg font-semibold" style="color: var(--text-1);" data-i18n="rankTitle">' + escapeHtml(t('rankTitle')) + '</h3>' +
            '<div class="flex flex-wrap gap-2" role="group" aria-label="' + escapeHtml(t('rankTitle')) + '">' +
            '<button type="button" class="nomad-chip rank-tab" data-rank-mode="income" aria-pressed="' + (incomeActive ? 'true' : 'false') + '" data-i18n="rankByIncome">' + escapeHtml(t('rankByIncome')) + '</button>' +
            '<button type="button" class="nomad-chip rank-tab" data-rank-mode="budget" aria-pressed="' + (incomeActive ? 'false' : 'true') + '" data-i18n="rankByBudget">' + escapeHtml(t('rankByBudget')) + '</button>' +
            '</div></div>' +
            '<div id="rankBudgetRow" class="mt-3 flex flex-wrap items-center gap-2"' + (incomeActive ? ' style="display: none;"' : '') + '>' +
            '<label for="rankBudgetInput" class="text-sm font-medium" style="color: var(--text-2);">' + escapeHtml(budgetLabel) + '</label>' +
            '<input id="rankBudgetInput" type="number" inputmode="decimal" min="0" step="0.01" class="xyz-input" style="width: 9rem;" value="' + escapeHtml(rankBudget) + '" placeholder="0.00">' +
            '</div>' +
            '<div id="rankList" class="mt-4">' + rankListHtml(viewState) + '</div>';
    }

    function buildResultHtml(result, viewState) {
        if (!window.NOMAD_ENGINE) return '';
        const sourceCity = result.source ? findCity(result.source.id) : null;
        const targetCity = findCity(result.target.id);
        if (!targetCity) return '';

        const rawOverride = Number(viewState.rentOverrideTarget);
        const rentOverride = Number.isFinite(rawOverride) && rawOverride > 0 ? rawOverride : null;
        const sourceBudget = sourceCity
            ? window.NOMAD_ENGINE.getBudget(
                sourceCity,
                viewState.tier,
                viewState.household,
                viewState.housing
            )
            : null;
        const targetBudget = window.NOMAD_ENGINE.getBudget(
            targetCity,
            viewState.tier,
            viewState.household,
            viewState.housing,
            'center',
            rentOverride
        );

        // 只有两城同国才隐藏签证备注；未选来源城时只展示目标城，备注照常显示。
        const sameCountry = sourceCity ? sourceCity.countryEn === targetCity.countryEn : false;
        const showVisa = !sameCountry;
        const targetCurrency = result.target.currency;
        // 展示币种跟随表单所选收入币种；主金额保持城市本币。
        const dispCur = viewState.currency || 'USD';
        const surplusNegative = result.monthlySurplusTargetLocal < 0;
        const yearlyNegative = result.yearlySurplusTargetLocal < 0;

        const fxSub = subLine(result.fxSalaryTargetUsd, targetCurrency, 'fx-disp', dispCur);
        const pppSub = subLine(result.pppEquivalentTargetUsd, targetCurrency, 'ppp-disp', dispCur);
        const targetCostSub = subLine(result.target.budgetUsd, targetCurrency, 'target-cost-disp', dispCur);
        const surplusSub = subLine(result.monthlySurplusTargetUsd, targetCurrency, 'surplus-disp', dispCur);
        const yearlySub = subLine(result.yearlySurplusTargetUsd, targetCurrency, 'yearly-disp', dispCur);
        const gapSub = subLine(result.pppVsFxGapTargetUsd, targetCurrency, 'gap-disp', dispCur);

        const pppAvailable = Number.isFinite(result.pppEquivalentTargetLocal);
        const gapAvailable = Number.isFinite(result.pppVsFxGapTargetLocal);
        const ratioAvailable = Number.isFinite(result.purchasingPowerRatio);
        const hintKey = pppAvailable ? null : 'needSourceCityHint';
        const hintText = pppAvailable
            ? ''
            : 'Select a current city to see the same-standard-of-living comparison.';

        const savingsCard = surplusNegative
            ? metricCard({
                labelKey: 'runwayMonths',
                labelEn: 'Runway with savings',
                descKey: 'runwayExplain',
                descEn: 'How many months your savings could cover the monthly shortfall at the target city.',
                valueKey: 'runway',
                valueText: monthsText(result.runwayMonths)
            })
            : metricCard({
                labelKey: 'savingsBuffer',
                labelEn: 'Savings buffer',
                descKey: 'bufferExplain',
                descEn: 'How many months your savings alone could cover the target city’s monthly cost.',
                valueKey: 'buffer',
                valueText: monthsText(result.bufferMonths)
            });

        // 主展示：汇率折算收入与同等生活所需并列。
        const mainCards = [
            metricCard({
                labelKey: 'fxIncome',
                labelEn: 'Income converted at the exchange rate',
                descKey: 'fxIncomeDesc',
                descEn: 'Your current income converted at the FX rate, purely a numerical conversion.',
                valueKey: 'fx-local',
                valueText: money(result.fxSalaryTargetLocal, targetCurrency),
                subKey: fxSub.key,
                subText: fxSub.text
            }),
            metricCard({
                labelKey: 'pppNeed',
                labelEn: 'Income needed for the same standard of living',
                descKey: 'pppIncomeDesc',
                descEn: 'The monthly income needed in the target city to keep the same standard of living.',
                valueKey: 'ppp-local',
                valueText: money(result.pppEquivalentTargetLocal, targetCurrency),
                subKey: pppSub.key,
                subText: pppSub.text,
                hintKey: hintKey,
                hintText: hintText
            })
        ].join('');

        const metrics = [
            metricCard({
                labelKey: 'targetMonthlyCost',
                labelEn: 'Target monthly cost',
                descKey: 'targetMonthlyCostDesc',
                descEn: 'Estimated monthly essentials at your chosen lifestyle and housing tier.',
                valueKey: 'target-cost-local',
                valueText: money(result.target.budgetLocal, targetCurrency),
                subKey: targetCostSub.key,
                subText: targetCostSub.text
            }),
            metricCard({
                labelKey: 'monthlySurplus',
                labelEn: 'Monthly surplus',
                descKey: 'monthlySurplusDesc',
                descEn: 'What remains each month after subtracting the target city’s monthly cost from your converted income.',
                valueKey: 'surplus-local',
                valueText: money(result.monthlySurplusTargetLocal, targetCurrency),
                subKey: surplusSub.key,
                subText: surplusSub.text,
                negative: surplusNegative
            }),
            metricCard({
                labelKey: 'savingsRate',
                labelEn: 'Savings rate',
                descKey: 'savingsRateDesc',
                descEn: 'Monthly surplus as a share of monthly income.',
                valueKey: 'savings',
                valueText: percent(result.savingsRate)
            }),
            metricCard({
                labelKey: 'yearlySurplus',
                labelEn: 'Yearly surplus',
                descKey: 'yearlySurplusDesc',
                descEn: 'Monthly surplus multiplied by 12.',
                valueKey: 'yearly-local',
                valueText: money(result.yearlySurplusTargetLocal, targetCurrency),
                subKey: yearlySub.key,
                subText: yearlySub.text,
                negative: yearlyNegative
            }),
            savingsCard,
            metricCard({
                labelKey: 'powerRatio',
                labelEn: 'Purchasing power ratio',
                descKey: 'powerRatioDesc',
                descEn: 'Above 1 means more comfortable than now; below 1 means tighter; around 1 means roughly the same.',
                valueKey: 'ratio',
                valueText: ratio(result.purchasingPowerRatio),
                hintKey: ratioAvailable ? null : hintKey,
                hintText: ratioAvailable ? '' : hintText
            }),
            metricCard({
                labelKey: 'pppFxGap',
                labelEn: 'Gap between the two measures',
                descKey: 'gapLegend',
                descEn: 'Gap = income needed for the same standard of living − FX-converted income; positive means the need is higher, negative means converted income is higher.',
                valueKey: 'gap-local',
                valueText: money(result.pppVsFxGapTargetLocal, targetCurrency),
                subKey: gapSub.key,
                subText: gapSub.text,
                hintKey: gapAvailable ? null : hintKey,
                hintText: gapAvailable ? '' : hintText
            })
        ].join('');

        const chipHtml = fxChip(result.fx);
        const headlineSub = subLine(
            result.monthlySurplusTargetUsd,
            targetCurrency,
            'headline-disp',
            dispCur
        );

        const breakdownPanels = sourceBudget
            ? budgetPanel(sourceCity, sourceBudget, result.source.budgetUsd, dispCur, false) +
              budgetPanel(targetCity, targetBudget, result.target.budgetUsd, dispCur, true)
            : budgetPanel(targetCity, targetBudget, result.target.budgetUsd, dispCur, true);

        const cityCards = sourceCity
            ? cityCard(sourceCity, showVisa, dispCur) + cityCard(targetCity, showVisa, dispCur)
            : cityCard(targetCity, showVisa, dispCur);

        return '<div class="space-y-8">' +
            '<section>' +
            '<h2 class="text-xl font-semibold" style="color: var(--text-1);" data-i18n="resultTitle">Results</h2>' +
            '<div class="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">' +
            '<p id="headlineVerdict" class="text-base font-medium" style="color: var(--text-1);">' + escapeHtml(headlineText(result)) + '</p>' +
            (chipHtml ? '<span class="ml-auto">' + chipHtml + '</span>' : '') +
            '</div>' +
            (headlineSub.text
                ? '<p id="headlineConverted" class="nomad-meta mt-1">≈ ' + headlineSub.text + '</p>'
                : '') +
            snapshotHeader(targetCity, result.fx) +
            '<div class="mt-4 grid gap-4 sm:grid-cols-2">' + mainCards + '</div>' +
            '<p id="dualCaliberVerdict" class="mt-4 text-sm font-medium" style="color: var(--text-1);">' + escapeHtml(dualVerdictText(result)) + '</p>' +
            '<div class="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">' + metrics + '</div>' +
            '</section>' +
            '<section>' +
            '<h3 class="text-lg font-semibold" style="color: var(--text-1);" data-i18n="breakdown">Breakdown</h3>' +
            '<p class="nomad-meta mt-1" data-i18n="' + (viewState.housing === 'expat' ? 'housingExpat' : 'housingLocal') + '">' + (viewState.housing === 'expat' ? 'Expat serviced' : 'Local rental') + '</p>' +
            '<div class="mt-4 grid gap-6 md:grid-cols-2">' +
            breakdownPanels +
            '</div></section>' +
            '<section class="grid gap-6 md:grid-cols-2">' +
            cityCards +
            '</section>' +
            chinaAlertHtml(targetCity, sourceCity) +
            '<section id="rankSection" class="mt-8">' + rankingSectionHtml(viewState) + '</section>' +
            '<div class="mt-6 flex flex-wrap items-center gap-3">' +
            '<button type="button" id="shareLinkBtn" class="nomad-chip rank-tab" style="cursor: pointer;" aria-label="' + escapeHtml(t('copyLink') || 'Copy link') + '" data-i18n="shareLink">' + escapeHtml(t('shareLink') || 'Copy share link') + '</button>' +
            '<span id="shareStatus" class="nomad-meta" role="status" aria-live="polite"></span>' +
            '</div>' +
            provenanceHtml() +
            '</div>';
    }

    function setResultText(key, text) {
        const node = els.resultArea.querySelector('[data-result="' + key + '"]');
        if (node) node.textContent = text;
    }

    function setResultColor(key, negative) {
        const node = els.resultArea.querySelector('[data-result="' + key + '"]');
        if (node) {
            node.style.color = negative ? 'var(--text-2)' : 'var(--text-1)';
        }
    }

    function updateResultValues(result) {
        const currency = result.target.currency;
        const dispCur = (lastState && lastState.currency) || 'USD';
        setResultText('target-cost-local', money(result.target.budgetLocal, currency));
        setResultText('target-cost-disp', money(usdToDisp(result.target.budgetUsd, dispCur), dispCur));
        setResultText('ppp-local', money(result.pppEquivalentTargetLocal, currency));
        setResultText('ppp-disp', money(usdToDisp(result.pppEquivalentTargetUsd, dispCur), dispCur));
        setResultText('fx-local', money(result.fxSalaryTargetLocal, currency));
        setResultText('fx-disp', money(usdToDisp(result.fxSalaryTargetUsd, dispCur), dispCur));
        setResultText('surplus-local', money(result.monthlySurplusTargetLocal, currency));
        setResultText('surplus-disp', money(usdToDisp(result.monthlySurplusTargetUsd, dispCur), dispCur));
        setResultText('savings', percent(result.savingsRate));
        setResultText('yearly-local', money(result.yearlySurplusTargetLocal, currency));
        setResultText('yearly-disp', money(usdToDisp(result.yearlySurplusTargetUsd, dispCur), dispCur));
        setResultText('ratio', ratio(result.purchasingPowerRatio));
        setResultText('gap-local', money(result.pppVsFxGapTargetLocal, currency));
        setResultText('gap-disp', money(usdToDisp(result.pppVsFxGapTargetUsd, dispCur), dispCur));
        if (result.monthlySurplusTargetLocal < 0) {
            setResultText('runway', monthsText(result.runwayMonths));
        } else {
            setResultText('buffer', monthsText(result.bufferMonths));
        }
        const headlineNode = els.resultArea.querySelector('#headlineVerdict');
        if (headlineNode) headlineNode.textContent = headlineText(result);
        const headlineConverted = els.resultArea.querySelector('#headlineConverted');
        if (headlineConverted) {
            headlineConverted.textContent = '≈ ' + money(
                usdToDisp(result.monthlySurplusTargetUsd, dispCur),
                dispCur
            );
        }
        const verdictNode = els.resultArea.querySelector('#dualCaliberVerdict');
        if (verdictNode) verdictNode.textContent = dualVerdictText(result);
        setResultText('target-total-local', money(result.target.budgetLocal, currency));
        setResultText('target-total-disp', money(usdToDisp(result.target.budgetUsd, dispCur), dispCur));
        if (result.source) {
            setResultText('source-total-local', money(result.source.budgetLocal, result.source.currency));
            setResultText('source-total-disp', money(usdToDisp(result.source.budgetUsd, dispCur), dispCur));
        }
        setResultColor('surplus-local', result.monthlySurplusTargetLocal < 0);
        setResultColor('yearly-local', result.yearlySurplusTargetLocal < 0);
    }

    function refreshRankList() {
        if (!lastState) return;
        const list = els.resultArea.querySelector('#rankList');
        if (!list) return;
        list.innerHTML = rankListHtml(lastState);
        refreshI18n();
    }

    function onRankModeClick(event) {
        const mode = event.currentTarget.dataset.rankMode;
        if (mode !== 'income' && mode !== 'budget') return;
        rankMode = mode;
        const tabs = els.resultArea.querySelectorAll('[data-rank-mode]');
        Array.prototype.forEach.call(tabs, function (button) {
            button.setAttribute(
                'aria-pressed',
                button.dataset.rankMode === mode ? 'true' : 'false'
            );
        });
        const row = els.resultArea.querySelector('#rankBudgetRow');
        if (row) row.style.display = mode === 'income' ? 'none' : 'flex';
        refreshRankList();
    }

    function onRankBudgetInput(event) {
        rankBudget = event.target.value;
        refreshRankList();
    }

    function attachResultListeners() {
        const rentInput = els.resultArea.querySelector('#targetRentInput');
        const resetBtn = els.resultArea.querySelector('#resetRentBtn');
        if (rentInput) {
            rentInput.addEventListener('input', onTargetRentInput);
            rentInput.addEventListener('change', onTargetRentChange);
            attachNumberGuard(rentInput);
        }
        if (resetBtn) {
            resetBtn.addEventListener('click', onResetRent);
        }
        const rankTabs = els.resultArea.querySelectorAll('[data-rank-mode]');
        Array.prototype.forEach.call(rankTabs, function (button) {
            button.addEventListener('click', onRankModeClick);
        });
        const rankBudgetInput = els.resultArea.querySelector('#rankBudgetInput');
        if (rankBudgetInput) {
            rankBudgetInput.addEventListener('input', onRankBudgetInput);
            attachNumberGuard(rankBudgetInput);
        }
        const shareBtn = els.resultArea.querySelector('#shareLinkBtn');
        if (shareBtn) shareBtn.addEventListener('click', onShareLink);
    }

    function renderResult(result, viewState) {
        const html = buildResultHtml(result, viewState);
        if (!html) {
            lastErrorKey = 'errorGeneric';
            renderError(lastErrorKey);
            return;
        }
        els.resultArea.innerHTML = html;
        refreshI18n();
        attachResultListeners();
    }

    function renderError(key) {
        const safeKey = key || 'errorGeneric';
        els.resultArea.innerHTML = '<p class="text-sm" style="color: var(--text-2);" data-i18n="' + safeKey + '" role="alert">Error</p>';
        refreshI18n();
    }

    function defaultTargetRent() {
        if (!lastState || !lastResult || !window.NOMAD_ENGINE) return 0;
        const targetCity = findCity(lastResult.target.id);
        if (!targetCity) return 0;
        const budget = window.NOMAD_ENGINE.getBudget(
            targetCity,
            lastState.tier,
            lastState.household,
            lastState.housing
        );
        return budget.items.rent;
    }

    function recomputeForLastState(override) {
        if (!lastState || !window.NOMAD_ENGINE) return;
        const nextState = Object.assign({}, lastState, { rentOverrideTarget: override });
        const result = window.NOMAD_ENGINE.compare(nextState);
        if (!result.valid) {
            lastResult = null;
            lastState = nextState;
            lastErrorKey = errorKeyFor(result.error);
            renderError(lastErrorKey);
            return;
        }
        const previousDeficit = lastResult
            ? lastResult.monthlySurplusTargetLocal < 0
            : null;
        const nextDeficit = result.monthlySurplusTargetLocal < 0;
        const signChanged = previousDeficit !== null && previousDeficit !== nextDeficit;

        lastState = nextState;
        lastResult = result;
        lastErrorKey = null;

        if (signChanged) {
            // 结余/赤字切换时整块重绘，保证存款卡标签与说明同步。
            renderResult(result, nextState);
            const rentInput = els.resultArea.querySelector('#targetRentInput');
            if (rentInput) {
                rentInput.focus();
            }
        } else {
            updateResultValues(result);
        }
        console.log('[NOMAD_ENGINE] compare (rent override)', result);
    }

    function onTargetRentInput(event) {
        const value = Number(event.target.value);
        const override = Number.isFinite(value) && value > 0 ? value : null;
        state.rentOverrideTarget = override;
        recomputeForLastState(override);
    }

    function onTargetRentChange(event) {
        const value = Number(event.target.value);
        if (!(Number.isFinite(value) && value > 0)) {
            const fallback = defaultTargetRent();
            state.rentOverrideTarget = null;
            event.target.value = inputNumber(fallback);
            recomputeForLastState(null);
        }
    }

    function onResetRent() {
        if (!lastState || !window.NOMAD_ENGINE) return;
        state.rentOverrideTarget = null;
        const nextState = Object.assign({}, lastState, { rentOverrideTarget: null });
        const result = window.NOMAD_ENGINE.compare(nextState);
        if (!result.valid) {
            lastResult = null;
            lastState = nextState;
            lastErrorKey = errorKeyFor(result.error);
            renderError(lastErrorKey);
            return;
        }
        lastState = nextState;
        lastResult = result;
        lastErrorKey = null;
        renderResult(result, nextState);
        console.log('[NOMAD_ENGINE] compare (rent reset)', result);
    }

    // 任何表单改动都清掉上一次结果，必须重新 Compare。
    function resetResultForInputChange() {
        state.rentOverrideTarget = null;
        clearErrors();
        clearCachedResult();
    }

    function onFromChange() {
        state.fromId = els.from.value;
        updateCurrencyOptions(true);
        resetResultForInputChange();
    }

    function onToChange() {
        state.toId = els.to.value;
        resetResultForInputChange();
    }

    function onIncomeInput() {
        state.income = els.income.value;
        resetResultForInputChange();
    }

    function onSavingsInput() {
        state.savings = els.savings.value;
        resetResultForInputChange();
    }

    function onCurrencyChange() {
        state.currency = els.currency.value;
        resetResultForInputChange();
    }

    function onHouseholdChange() {
        state.household = els.household.value;
        resetResultForInputChange();
    }

    function onTierChange() {
        state.tier = els.tier.value;
        resetResultForInputChange();
    }

    function onHousingChange() {
        state.housing = els.housing.value;
        updateHousingHint();
        resetResultForInputChange();
    }

    function setCityError(key) {
        if (!els.cityError) return;
        if (!key) {
            els.cityError.hidden = true;
            return;
        }
        els.cityError.setAttribute('data-i18n', key);
        els.cityError.hidden = false;
        refreshI18n();
    }

    function onCompareSubmit(event) {
        event.preventDefault();

        state.fromId = els.from.value;
        state.toId = els.to.value;
        state.income = els.income.value;
        state.currency = els.currency.value;
        state.savings = els.savings.value;
        state.household = els.household.value;
        state.tier = els.tier.value;
        state.housing = els.housing.value;

        const destinationMissing = !state.toId;
        const sameCity = !!state.fromId && state.fromId === state.toId;
        const incomeValue = Number(state.income);
        const incomeValid = String(state.income).trim() !== '' &&
            Number.isFinite(incomeValue) &&
            incomeValue > 0;

        const cityErrorKey = destinationMissing
            ? 'errDestinationReq'
            : (sameCity ? 'errSameCity' : null);

        setCityError(cityErrorKey);
        els.incomeError.hidden = incomeValid;

        if (incomeValid) {
            state.income = incomeValue;
        }

        // 存款可选：留空或非法一律按 0，并统一转成数字交给引擎。
        const savingsRaw = String(state.savings).trim();
        const savingsValue = savingsRaw === '' ? 0 : Number(savingsRaw);
        state.savings = Number.isFinite(savingsValue) && savingsValue > 0 ? savingsValue : 0;

        if (cityErrorKey || !incomeValid) {
            lastResult = null;
            lastState = snapshotState();
            lastErrorKey = cityErrorKey || 'errIncome';
            renderError(lastErrorKey);
            return;
        }

        const result = (window.NOMAD_ENGINE && typeof window.NOMAD_ENGINE.compare === 'function')
            ? window.NOMAD_ENGINE.compare(state)
            : null;

        if (!result || !result.valid) {
            lastResult = null;
            lastState = snapshotState();
            lastErrorKey = errorKeyFor(result ? result.error : 'errorGeneric');
            renderError(lastErrorKey);
            return;
        }

        const viewState = snapshotState();
        lastState = viewState;
        lastResult = result;
        lastErrorKey = null;
        renderResult(result, viewState);

        console.log('[NOMAD_FORM] state', {
            fromId: state.fromId,
            income: state.income,
            currency: state.currency,
            savings: state.savings,
            household: state.household,
            toId: state.toId,
            tier: state.tier,
            housing: state.housing,
            rentOverrideTarget: state.rentOverrideTarget
        });
        console.log('[NOMAD_ENGINE] compare', result);
    }

    function onLanguageChange() {
        const lang = getLang();
        if (lang === lastLang) return;
        lastLang = lang;
        rebuildCityOptions();
        updateCurrencyOptions(false);
        syncSeo();
        buildFaqSchema();

        if (lastResult) {
            renderResult(lastResult, lastState);
        } else if (lastErrorKey) {
            renderError(lastErrorKey);
        }
    }

    // 聚焦时拦截滚轮，避免 number 输入被误改；失焦后不拦截，页面可正常滚动。
    function attachNumberGuard(input) {
        if (!input) return;
        input.addEventListener('wheel', function (event) {
            if (document.activeElement === input) {
                event.preventDefault();
            }
        }, { passive: false });
    }

    function init() {
        const from = document.getElementById('fromCity');
        const to = document.getElementById('toCity');
        const income = document.getElementById('income');
        const currency = document.getElementById('currency');
        const savings = document.getElementById('savings');
        const household = document.getElementById('household');
        const tier = document.getElementById('tier');
        const housing = document.getElementById('housing');
        const form = document.getElementById('compareForm');
        const cityError = document.getElementById('cityError');
        const incomeError = document.getElementById('incomeError');
        const resultArea = document.getElementById('resultArea');

        if (!from || !to || !income || !currency || !savings || !household || !tier ||
            !housing || !form || !cityError || !incomeError || !resultArea) {
            return;
        }

        allCities = Array.isArray(window.NOMAD_CITIES) ? window.NOMAD_CITIES : [];
        els = {
            from: from,
            to: to,
            income: income,
            currency: currency,
            savings: savings,
            household: household,
            tier: tier,
            housing: housing,
            form: form,
            cityError: cityError,
            incomeError: incomeError,
            resultArea: resultArea
        };

        lastLang = getLang();

        const autoCompare = applyShareParams();

        rebuildCityOptions();
        updateCurrencyOptions(false);
        syncSelectsFromState();
        els.income.value = state.income;
        els.savings.value = state.savings;
        updateHousingHint();

        els.from.addEventListener('change', onFromChange);
        els.to.addEventListener('change', onToChange);
        els.income.addEventListener('input', onIncomeInput);
        els.savings.addEventListener('input', onSavingsInput);
        els.currency.addEventListener('change', onCurrencyChange);
        els.household.addEventListener('change', onHouseholdChange);
        els.tier.addEventListener('change', onTierChange);
        els.housing.addEventListener('change', onHousingChange);
        els.form.addEventListener('submit', onCompareSubmit);
        attachNumberGuard(els.income);
        attachNumberGuard(els.savings);

        const methodologyToggle = document.getElementById('methodologyToggle');
        if (methodologyToggle) {
            methodologyToggle.addEventListener('click', onMethodologyToggle);
        }
        document.addEventListener('click', onMethodologyLinkClick);

        // 语言切换后重绘城市选项与已有结果；静态标签由 XYZ.initI18n 更新。
        if ('MutationObserver' in window) {
            new MutationObserver(onLanguageChange).observe(document.documentElement, {
                attributes: true,
                attributeFilter: ['lang']
            });
        } else {
            const toggle = document.getElementById('langToggle');
            if (toggle) {
                toggle.addEventListener('click', function () {
                    setTimeout(onLanguageChange, 0);
                });
            }
        }

        if (autoCompare) {
            onCompareSubmit({ preventDefault: function () {} });
        }

        syncSeo();
        buildFaqSchema();
    }

    document.addEventListener('DOMContentLoaded', init);
})();
