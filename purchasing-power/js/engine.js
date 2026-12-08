/**
 * purchasing-power/js/engine.js
 *
 * 纯函数计算引擎：生活包、PPP/FX 双口径与结余。
 * - 不操作 DOM，不读写表单。
 * - 相同输入与同一份 NOMAD_CITIES 必得相同输出。
 * - 不负责格式化；比率保留原始数值。
 */
(function () {
    'use strict';

    const HOUSEHOLD_FACTORS = {
        single: { rent: 1, food: 1 },
        couple: { rent: 1.3, food: 1.6 },
        family: { rent: 1.6, food: 1.9 }
    };

    function finiteNonNegative(value) {
        return typeof value === 'number' && Number.isFinite(value) && value >= 0
            ? value
            : 0;
    }

    /**
     * 计算某城在指定档位/家庭/住房下的月度生活包（当地币）。
     * @param {object} city NOMAD_CITIES 中的城市对象
     * @param {string} tier budget|balanced|comfort|luxury
     * @param {string} household single|couple|family
     * @param {string} housing local|expat
     * @param {string} location center|outside，默认 center
     * @returns {{items: object, total: number, currency: string|null}}
     */
    function getBudget(city, tier, household, housing, location = 'center', rentOverride) {
        const loc = location || 'center';
        const factors = HOUSEHOLD_FACTORS[household] || HOUSEHOLD_FACTORS.single;
        const tierData = city && city.tiers ? city.tiers[tier] : null;
        const housingData = city && city.housingTiers ? city.housingTiers[housing] : null;
        const rentKey = loc === 'outside' ? 'rentOutside' : 'rentCenter';
        const baseRent = housingData ? finiteNonNegative(housingData[rentKey]) : 0;
        const override = (typeof rentOverride === 'number' &&
            Number.isFinite(rentOverride) && rentOverride > 0)
            ? rentOverride
            : null;

        const items = {
            rent: 0,
            coworking: 0,
            food: 0,
            transport: 0,
            utilitiesInternet: 0,
            leisure: 0,
            insurance: 0,
            visaAmortized: 0
        };

        if (tierData) {
            // 覆盖值视为最终 Rent 行，不再二次乘家庭房租系数。
            items.rent = override !== null ? override : baseRent * factors.rent;
            items.coworking = finiteNonNegative(tierData.coworking);
            items.food = finiteNonNegative(tierData.food) * factors.food;
            items.transport = finiteNonNegative(tierData.transport);
            items.utilitiesInternet = finiteNonNegative(tierData.utilitiesInternet);
            items.leisure = finiteNonNegative(tierData.leisure);
            items.insurance = finiteNonNegative(tierData.insurance);
            items.visaAmortized = finiteNonNegative(tierData.visaAmortized);
        }

        const total = items.rent + items.coworking + items.food + items.transport +
            items.utilitiesInternet + items.leisure + items.insurance + items.visaAmortized;

        return {
            items: items,
            total: total,
            currency: city && city.currency ? city.currency : null
        };
    }

    function toFiniteNumber(value) {
        if (typeof value === 'number') return Number.isFinite(value) ? value : null;
        if (typeof value === 'string' && value.trim() !== '') {
            const parsed = Number(value);
            return Number.isFinite(parsed) ? parsed : null;
        }
        return null;
    }

    // 币种 → fxToUsd 映射：同一币种取首个城市的汇率；USD 固定为 1。
    function buildCurrencyMap(cities) {
        const map = { USD: 1 };
        cities.forEach(function (city) {
            if (!city || !city.currency) return;
            if (Object.prototype.hasOwnProperty.call(map, city.currency)) return;
            if (Number.isFinite(city.fxToUsd) && city.fxToUsd > 0) {
                map[city.currency] = city.fxToUsd;
            }
        });
        return map;
    }

    // 准实时汇率端点预留：默认关闭，本步不发起任何外部网络请求。
    // 未来启用时填写 endpoint（支持 {src}/{tgt} 占位）并把 enabled 置为 true。
    const FX_REMOTE = {
        enabled: false,
        endpoint: '', // 示例：'https://api.example.com/fx?from={src}&to={tgt}'
        timeoutMs: 4000
    };

    // 目标币种的快照月份：取该币种城市中最新的 updatedAt。
    function snapshotForCurrency(cities, currency) {
        let latest = null;
        cities.forEach(function (city) {
            if (!city || city.currency !== currency) return;
            if (typeof city.updatedAt === 'string' && city.updatedAt) {
                if (!latest || city.updatedAt > latest) latest = city.updatedAt;
            }
        });
        return latest;
    }

    /**
     * 汇率获取抽象（默认静态路径，不发起外部请求）。
     * 用城市静态 fxToUsd 计算 1 srcCur 可兑换的 tgtCur；任一币种缺失时 rate=null。
     * 失败/离线/file:// 由调用方回退静态口径，不抛异常、不产生 NaN/Infinity。
     * @param {string} srcCur 源币种
     * @param {string} tgtCur 目标币种
     * @param {string} [snapshotHint] 快照月份提示，缺省取目标币种城市最新 updatedAt
     * @returns {{srcCur: string|null, tgtCur: string|null, rate: number|null, source: string, snapshot: string|null}}
     */
    function getFxRate(srcCur, tgtCur, snapshotHint) {
        const cities = Array.isArray(window.NOMAD_CITIES) ? window.NOMAD_CITIES : [];
        const map = buildCurrencyMap(cities);
        const srcRate = map[srcCur];
        const tgtRate = map[tgtCur];
        const valid = typeof srcCur === 'string' && typeof tgtCur === 'string' &&
            Number.isFinite(srcRate) && srcRate > 0 &&
            Number.isFinite(tgtRate) && tgtRate > 0;
        const rate = valid ? srcRate / tgtRate : null;
        return {
            srcCur: srcCur || null,
            tgtCur: tgtCur || null,
            rate: Number.isFinite(rate) && rate > 0 ? rate : null,
            source: 'static',
            snapshot: snapshotHint || snapshotForCurrency(cities, tgtCur) || null
        };
    }

    // 准实时汇率接口预留：仅在 FX_REMOTE.enabled 时走 fetch。
    // 关闭、离线、file://、超时、非 2xx 或非法数值一律回退静态汇率，不抛异常。
    function getFxRateAsync(srcCur, tgtCur, snapshotHint) {
        const fallback = getFxRate(srcCur, tgtCur, snapshotHint);
        const canFetch = FX_REMOTE.enabled && FX_REMOTE.endpoint &&
            typeof fetch === 'function' &&
            typeof window !== 'undefined' &&
            !(window.location && window.location.protocol === 'file:');
        if (!canFetch) return Promise.resolve(fallback);

        const url = FX_REMOTE.endpoint
            .replace('{src}', encodeURIComponent(srcCur || ''))
            .replace('{tgt}', encodeURIComponent(tgtCur || ''));
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = controller
            ? setTimeout(function () { controller.abort(); }, FX_REMOTE.timeoutMs)
            : null;

        function clearTimer() {
            if (timer) clearTimeout(timer);
        }

        return fetch(url, {
            signal: controller ? controller.signal : undefined,
            cache: 'no-store'
        })
            .then(function (response) {
                if (!response || !response.ok) {
                    throw new Error('fx_http_' + (response ? response.status : 'na'));
                }
                return response.json();
            })
            .then(function (payload) {
                const rate = toFiniteNumber(payload && (payload.rate || payload.fx));
                if (rate === null || rate <= 0) throw new Error('fx_invalid_rate');
                return {
                    srcCur: srcCur || null,
                    tgtCur: tgtCur || null,
                    rate: rate,
                    source: 'remote',
                    snapshot: (payload && payload.snapshot) || fallback.snapshot || null
                };
            })
            .catch(function (error) {
                console.warn('[NOMAD_ENGINE] fx remote failed, fallback to static: ' +
                    (error && error.message ? error.message : error));
                return fallback;
            })
            .then(function (result) {
                clearTimer();
                return result;
            });
    }

    /**
     * 比较当前情况与目的城市，返回 FX/PPP 双口径、结余与存款指标。
     * @param {object} state 表单状态 { fromId, income, currency, savings, household, toId, tier, housing }
     * @returns {object} 成功时 valid=true 并返回结构化数值；失败时 valid=false + error
     */
    function compare(state) {
        const input = state || {};
        const cities = Array.isArray(window.NOMAD_CITIES) ? window.NOMAD_CITIES : [];
        const sourceCity = input.fromId
            ? cities.find(function (city) { return city.id === input.fromId; })
            : null;
        const targetCity = input.toId
            ? cities.find(function (city) { return city.id === input.toId; })
            : null;

        if (input.fromId && !sourceCity) {
            return { valid: false, error: 'city_not_found' };
        }
        if (!targetCity) {
            return { valid: false, error: 'city_not_found' };
        }

        const income = toFiniteNumber(input.income);
        if (income === null || income <= 0) {
            return { valid: false, error: 'invalid_income' };
        }

        // 所选币种走独立汇率映射，与是否选择来源城无关。
        const currency = input.currency || 'USD';
        const currencyMap = buildCurrencyMap(cities);
        const currencyFx = currencyMap[currency];
        if (!Number.isFinite(currencyFx) || currencyFx <= 0) {
            return { valid: false, error: 'invalid_currency' };
        }

        const sourceFx = sourceCity ? sourceCity.fxToUsd : null;
        const targetFx = targetCity.fxToUsd;
        if ((sourceCity && (!Number.isFinite(sourceFx) || sourceFx <= 0)) ||
            !Number.isFinite(targetFx) || targetFx <= 0) {
            return { valid: false, error: 'invalid_budget' };
        }

        const incomeUsd = income * currencyFx;
        if (!Number.isFinite(incomeUsd) || incomeUsd <= 0) {
            return { valid: false, error: 'invalid_income' };
        }

        // 来源城可选：未选时只算 FX 口径，平价指标返回 null。
        const sourceBudget = sourceCity
            ? getBudget(sourceCity, input.tier, input.household, input.housing)
            : null;
        const rawOverride = input.rentOverrideTarget;
        const parsedOverride = (typeof rawOverride === 'number' || typeof rawOverride === 'string')
            ? Number(rawOverride)
            : NaN;
        const targetRentOverride = Number.isFinite(parsedOverride) && parsedOverride > 0
            ? parsedOverride
            : null;
        const targetBudget = getBudget(
            targetCity,
            input.tier,
            input.household,
            input.housing,
            'center',
            targetRentOverride
        );
        const bO = sourceBudget ? sourceBudget.total : null;
        const bT = targetBudget.total;
        if (!Number.isFinite(bT) || bT <= 0) {
            return { valid: false, error: 'invalid_budget' };
        }
        if (sourceCity && (!Number.isFinite(bO) || bO <= 0)) {
            return { valid: false, error: 'invalid_budget' };
        }

        const incomeSourceLocal = sourceCity ? incomeUsd / sourceFx : null;
        const fxSalaryTargetLocal = incomeUsd / targetFx;
        if (!Number.isFinite(fxSalaryTargetLocal)) {
            return { valid: false, error: 'invalid_income' };
        }

        // 存款与收入同币种：留空/非法按 0；折算到目标城本币用于安全垫/可支撑月数。
        const rawSavings = toFiniteNumber(input.savings);
        const savings = rawSavings === null ? 0 : Math.max(0, rawSavings);
        const savingsUsd = savings * currencyFx;
        const savingsLocal = savingsUsd / targetFx;

        const monthlySurplusTargetLocal = fxSalaryTargetLocal - bT;
        const savingsRate = fxSalaryTargetLocal === 0
            ? null
            : monthlySurplusTargetLocal / fxSalaryTargetLocal;
        const yearlySurplusTargetLocal = monthlySurplusTargetLocal * 12;

        let bufferMonths = null;
        let runwayMonths = null;
        if (Number.isFinite(savingsLocal)) {
            if (monthlySurplusTargetLocal >= 0) {
                bufferMonths = savingsLocal / bT;
            } else {
                // M < 0：赤字 D = B_t − S_t = −M。
                const deficit = -monthlySurplusTargetLocal;
                runwayMonths = savings <= 0 ? 0 : savingsLocal / deficit;
            }
        }

        const hasSource = !!sourceCity;
        const pppEquivalentTargetLocal = hasSource
            ? incomeSourceLocal * (bT / bO)
            : null;
        const purchasingPowerRatio = hasSource
            ? (fxSalaryTargetLocal / bT) / (incomeSourceLocal / bO)
            : null;
        const pppVsFxGapTargetLocal = hasSource
            ? pppEquivalentTargetLocal - fxSalaryTargetLocal
            : null;

        function toTargetUsd(value) {
            return value === null ? null : value * targetFx;
        }

        // 参考汇率结构：1 srcCur = rate tgtCur，经静态适配器生成，供后续替换准实时接口。
        const fxSrcCur = sourceCity ? sourceCity.currency : currency;
        const fx = getFxRate(fxSrcCur, targetCity.currency, targetCity.updatedAt);

        return {
            valid: true,
            hasSource: hasSource,
            incomeUsd: incomeUsd,
            fx: fx,
            source: sourceCity ? {
                id: sourceCity.id,
                currency: sourceCity.currency,
                budgetLocal: bO,
                budgetUsd: bO * sourceFx,
                fxToUsd: sourceFx
            } : null,
            target: {
                id: targetCity.id,
                currency: targetCity.currency,
                budgetLocal: bT,
                budgetUsd: bT * targetFx
            },
            incomeSourceLocal: incomeSourceLocal,
            savings: savings,
            savingsUsd: savingsUsd,
            savingsLocal: savingsLocal,
            fxSalaryTargetLocal: fxSalaryTargetLocal,
            fxSalaryTargetUsd: toTargetUsd(fxSalaryTargetLocal),
            pppEquivalentTargetLocal: pppEquivalentTargetLocal,
            pppEquivalentTargetUsd: toTargetUsd(pppEquivalentTargetLocal),
            monthlySurplusTargetLocal: monthlySurplusTargetLocal,
            monthlySurplusTargetUsd: toTargetUsd(monthlySurplusTargetLocal),
            savingsRate: savingsRate,
            yearlySurplusTargetLocal: yearlySurplusTargetLocal,
            yearlySurplusTargetUsd: toTargetUsd(yearlySurplusTargetLocal),
            purchasingPowerRatio: purchasingPowerRatio,
            pppVsFxGapTargetLocal: pppVsFxGapTargetLocal,
            pppVsFxGapTargetUsd: toTargetUsd(pppVsFxGapTargetLocal),
            bufferMonths: bufferMonths,
            runwayMonths: runwayMonths
        };
    }

    /**
     * 多城收入排行：复用收入/币种/档位/家庭/住房，按目标城月结余降序取前 5。
     * 来源城不参与排行；缺城、零汇率、非正收入跳过并告警。
     * @param {object} state 表单状态
     * @param {Array} candidates 城市对象或城市 id 列表
     * @returns {Array} [{ cityId, currency, costLocal, costUsd, incomeLocal, surplusLocal, surplusUsd, savingsRate }]
     */
    function rankByIncome(state, candidates) {
        const input = state || {};
        const cities = Array.isArray(window.NOMAD_CITIES) ? window.NOMAD_CITIES : [];
        const list = Array.isArray(candidates) && candidates.length ? candidates : cities;
        const income = toFiniteNumber(input.income);
        const currency = input.currency || 'USD';
        const currencyFx = buildCurrencyMap(cities)[currency];

        if (income === null || income <= 0 ||
            !Number.isFinite(currencyFx) || currencyFx <= 0) {
            console.warn('[NOMAD_ENGINE] rankByIncome skipped: invalid income or currency');
            return [];
        }

        const incomeUsd = income * currencyFx;
        const items = [];

        list.forEach(function (item) {
            const city = typeof item === 'string'
                ? cities.find(function (entry) { return entry.id === item; })
                : item;
            if (!city || !city.id) {
                console.warn('[NOMAD_ENGINE] rankByIncome skipped: missing city');
                return;
            }
            if (city.id === input.fromId) return;
            if (!Number.isFinite(city.fxToUsd) || city.fxToUsd <= 0) {
                console.warn('[NOMAD_ENGINE] rankByIncome skipped ' + city.id + ': invalid fx');
                return;
            }
            const budget = getBudget(city, input.tier, input.household, input.housing);
            if (!Number.isFinite(budget.total) || budget.total <= 0) {
                console.warn('[NOMAD_ENGINE] rankByIncome skipped ' + city.id + ': invalid budget');
                return;
            }
            const fxSalaryLocal = incomeUsd / city.fxToUsd;
            if (!Number.isFinite(fxSalaryLocal)) {
                console.warn('[NOMAD_ENGINE] rankByIncome skipped ' + city.id + ': invalid income');
                return;
            }
            const surplusLocal = fxSalaryLocal - budget.total;
            items.push({
                cityId: city.id,
                currency: city.currency,
                costLocal: budget.total,
                costUsd: budget.total * city.fxToUsd,
                incomeLocal: fxSalaryLocal,
                surplusLocal: surplusLocal,
                surplusUsd: surplusLocal * city.fxToUsd,
                savingsRate: fxSalaryLocal === 0 ? null : surplusLocal / fxSalaryLocal
            });
        });

        items.sort(function (a, b) {
            return b.surplusLocal - a.surplusLocal || a.costLocal - b.costLocal;
        });
        return items.slice(0, 5);
    }

    /**
     * 预算可负担城市：预算已归一 USD，逐城比较 B_t(USD) ≤ budgetUsd。
     * @param {number} budgetUsd 已归一 USD 的月预算
     * @param {object} state 表单状态
     * @param {Array} candidates 城市对象或城市 id 列表
     * @returns {{affordable: Array, overBudget: Array, error: string|null}}
     */
    function affordableByBudget(budgetUsd, state, candidates) {
        const input = state || {};
        const cities = Array.isArray(window.NOMAD_CITIES) ? window.NOMAD_CITIES : [];
        const list = Array.isArray(candidates) && candidates.length ? candidates : cities;
        const budget = toFiniteNumber(budgetUsd);

        if (budget === null || budget <= 0) {
            return { affordable: [], overBudget: [], error: 'invalid_budget' };
        }

        const affordable = [];
        const overBudget = [];

        list.forEach(function (item) {
            const city = typeof item === 'string'
                ? cities.find(function (entry) { return entry.id === item; })
                : item;
            if (!city || !city.id) {
                console.warn('[NOMAD_ENGINE] affordableByBudget skipped: missing city');
                return;
            }
            if (city.id === input.fromId) return;
            if (!Number.isFinite(city.fxToUsd) || city.fxToUsd <= 0) {
                console.warn('[NOMAD_ENGINE] affordableByBudget skipped ' + city.id + ': invalid fx');
                return;
            }
            const cityBudget = getBudget(city, input.tier, input.household, input.housing);
            if (!Number.isFinite(cityBudget.total) || cityBudget.total <= 0) {
                console.warn('[NOMAD_ENGINE] affordableByBudget skipped ' + city.id + ': invalid budget');
                return;
            }
            const costUsd = cityBudget.total * city.fxToUsd;
            if (!Number.isFinite(costUsd)) {
                console.warn('[NOMAD_ENGINE] affordableByBudget skipped ' + city.id + ': invalid cost');
                return;
            }
            const headroomUsd = budget - costUsd;
            const row = {
                cityId: city.id,
                currency: city.currency,
                costLocal: cityBudget.total,
                costUsd: costUsd,
                headroomLocal: headroomUsd / city.fxToUsd,
                headroomUsd: headroomUsd
            };
            if (costUsd <= budget) affordable.push(row);
            else overBudget.push(row);
        });

        affordable.sort(function (a, b) { return a.costUsd - b.costUsd; });
        overBudget.sort(function (a, b) { return a.costUsd - b.costUsd; });
        return { affordable: affordable, overBudget: overBudget, error: null };
    }

    window.NOMAD_ENGINE = {
        getBudget: getBudget,
        getFxRate: getFxRate,
        getFxRateAsync: getFxRateAsync,
        compare: compare,
        rankByIncome: rankByIncome,
        affordableByBudget: affordableByBudget
    };

    // 控制台自检：北京 ¥25,000 / 存款 ¥100,000 / Balanced / Single → 清迈；含赤字与无来源城样例。
    (function selfCheck() {
        const cities = window.NOMAD_CITIES;
        if (!Array.isArray(cities)) return;

        const sample = {
            fromId: 'beijing',
            income: 25000,
            currency: 'CNY',
            savings: 100000,
            household: 'single',
            toId: 'chiang-mai',
            tier: 'balanced',
            housing: 'local'
        };

        const result = compare(sample);
        const resultAgain = compare(sample);

        console.log('[NOMAD_ENGINE] sample state', sample);
        console.log('[NOMAD_ENGINE] sample result', result);

        if (!result.valid) {
            console.warn('[NOMAD_ENGINE] self-check failed: ' + result.error);
            return;
        }

        const from = cities.find(function (city) { return city.id === 'beijing'; });
        const to = cities.find(function (city) { return city.id === 'chiang-mai'; });
        const sourceBudget = getBudget(from, 'balanced', 'single', 'local');
        const targetBudget = getBudget(to, 'balanced', 'single', 'local');

        console.log('[NOMAD_ENGINE] source budget items', sourceBudget);
        console.log('[NOMAD_ENGINE] target budget items', targetBudget);

        function manualBudget(city) {
            const tierData = city.tiers.balanced;
            return city.housingTiers.local.rentCenter +
                tierData.coworking + tierData.food + tierData.transport +
                tierData.utilitiesInternet + tierData.leisure +
                tierData.insurance + tierData.visaAmortized;
        }

        const bO = manualBudget(from);
        const bT = manualBudget(to);
        const incomeUsd = 25000 * from.fxToUsd;
        const sO = incomeUsd / from.fxToUsd;
        const sT = incomeUsd / to.fxToUsd;
        const sEq = sO * (bT / bO);
        const surplus = sT - bT;
        const savingsRateExpected = surplus / sT;
        const ratio = (sT / bT) / (sO / bO);
        const savingsLocal = (100000 * from.fxToUsd) / to.fxToUsd;
        const bufferExpected = savingsLocal / bT;

        const reverse = compare({
            fromId: 'chiang-mai',
            income: 3725,
            currency: 'USD',
            household: 'single',
            toId: 'beijing',
            tier: 'balanced',
            housing: 'local'
        });
        const directionOk = result.purchasingPowerRatio > 1 &&
            reverse.valid &&
            reverse.purchasingPowerRatio < 1;
        const ratioFinite = Number.isFinite(result.purchasingPowerRatio) &&
            Number.isFinite(reverse.purchasingPowerRatio);

        // 赤字样例：收入不足，存款可支撑 runwayMonths。
        const deficitState = {
            fromId: 'beijing',
            income: 8000,
            currency: 'CNY',
            savings: 25000,
            household: 'single',
            toId: 'chiang-mai',
            tier: 'balanced',
            housing: 'local'
        };
        const deficit = compare(deficitState);
        const dST = (8000 * from.fxToUsd) / to.fxToUsd;
        const dDeficit = bT - dST;
        const dSavingsLocal = (25000 * from.fxToUsd) / to.fxToUsd;
        const dRunwayExpected = dSavingsLocal / dDeficit;
        const zeroSavings = compare(Object.assign({}, deficitState, { savings: 0 }));

        // 无来源城：FX 结果照常，PPP/倍数/差额为 null；存款安全垫仍可算。
        const noSourceState = {
            fromId: '',
            income: 3000,
            currency: 'USD',
            savings: 1000,
            household: 'single',
            toId: 'chiang-mai',
            tier: 'balanced',
            housing: 'local'
        };
        const noSource = compare(noSourceState);
        const nsST = 3000 / to.fxToUsd;
        const nsBufferExpected = (1000 / to.fxToUsd) / bT;

        // 无来源城 + 非 USD 币种：仍按币种映射换算，验证不再依赖来源城。
        const noSourceThb = compare(Object.assign({}, noSourceState, {
            currency: 'THB',
            income: 100000,
            savings: 0
        }));
        // 映射中缺失的币种必须显式报 invalid_currency。
        const invalidCurrency = compare(Object.assign({}, sample, { currency: 'XXX' }));

        // 多城排行与预算列表：结构、排序与数值不变量。
        const ranked = rankByIncome(sample, cities);
        const rankedInvalid = rankByIncome(Object.assign({}, sample, { income: 0 }), cities);
        const afford = affordableByBudget(2000, sample, cities);
        const affordZero = affordableByBudget(0, sample, cities);

        const rankOk = ranked.length > 0 && ranked.length <= 5 &&
            ranked.every(function (row) {
                return row.cityId !== 'beijing' &&
                    Number.isFinite(row.costLocal) &&
                    Number.isFinite(row.surplusLocal) &&
                    Number.isFinite(row.savingsRate);
            }) &&
            ranked.every(function (row, index) {
                return index === 0 || ranked[index - 1].surplusLocal >= row.surplusLocal;
            });
        const rankInvalidOk = rankedInvalid.length === 0;
        const affordOk = afford.error === null &&
            afford.affordable.length > 0 &&
            afford.affordable.every(function (row) {
                return row.costUsd <= 2000 && row.cityId !== 'beijing';
            }) &&
            afford.overBudget.every(function (row) { return row.costUsd > 2000; }) &&
            afford.affordable.every(function (row, index) {
                return index === 0 || afford.affordable[index - 1].costUsd <= row.costUsd;
            }) &&
            afford.affordable.every(function (row) {
                return Math.abs(row.headroomUsd - (2000 - row.costUsd)) < 1e-6;
            });
        const affordZeroOk = affordZero.error === 'invalid_budget' &&
            affordZero.affordable.length === 0 &&
            affordZero.overBudget.length === 0;
        const listsNumbersOk = ranked.concat(afford.affordable, afford.overBudget).every(function (row) {
            return Object.keys(row).every(function (key) {
                return typeof row[key] !== 'number' || Number.isFinite(row[key]);
            });
        });

        const checks = [
            ['source.budgetLocal', result.source.budgetLocal, bO],
            ['target.budgetLocal', result.target.budgetLocal, bT],
            ['source.budgetUsd', result.source.budgetUsd, bO * from.fxToUsd],
            ['target.budgetUsd', result.target.budgetUsd, bT * to.fxToUsd],
            ['incomeSourceLocal', result.incomeSourceLocal, sO],
            ['fxSalaryTargetLocal', result.fxSalaryTargetLocal, sT],
            ['pppEquivalentTargetLocal', result.pppEquivalentTargetLocal, sEq],
            ['monthlySurplusTargetLocal', result.monthlySurplusTargetLocal, surplus],
            ['savingsRate', result.savingsRate, savingsRateExpected],
            ['yearlySurplusTargetLocal', result.yearlySurplusTargetLocal, surplus * 12],
            ['purchasingPowerRatio', result.purchasingPowerRatio, ratio],
            ['pppVsFxGapTargetLocal', result.pppVsFxGapTargetLocal, sEq - sT],
            ['savingsLocal', result.savingsLocal, savingsLocal],
            ['bufferMonths', result.bufferMonths, bufferExpected],
            ['runwayMonths(null)', result.runwayMonths, null]
        ];

        const deviations = checks.filter(function (check) {
            const actual = check[1];
            const expected = check[2];
            if (expected === null) return actual !== null;
            const denominator = Math.max(Math.abs(expected), 1e-9);
            return !Number.isFinite(actual) ||
                Math.abs(actual - expected) / denominator >= 0.01;
        });

        const repeatable = JSON.stringify(result) === JSON.stringify(resultAgain);
        const deficitOk = deficit.valid &&
            Number.isFinite(deficit.runwayMonths) &&
            Math.abs(deficit.runwayMonths - dRunwayExpected) /
                Math.max(dRunwayExpected, 1e-9) < 0.01 &&
            deficit.bufferMonths === null;
        const zeroSavingsOk = zeroSavings.valid && zeroSavings.runwayMonths === 0;
        const noSourceOk = noSource.valid &&
            noSource.hasSource === false &&
            noSource.source === null &&
            noSource.pppEquivalentTargetLocal === null &&
            noSource.purchasingPowerRatio === null &&
            noSource.pppVsFxGapTargetLocal === null &&
            Number.isFinite(noSource.fxSalaryTargetLocal) &&
            Math.abs(noSource.fxSalaryTargetLocal - nsST) /
                Math.max(nsST, 1e-9) < 0.01 &&
            noSource.runwayMonths === null &&
            Number.isFinite(noSource.bufferMonths) &&
            Math.abs(noSource.bufferMonths - nsBufferExpected) /
                Math.max(nsBufferExpected, 1e-9) < 0.01;
        const fxOk = result.fx &&
            result.fx.srcCur === from.currency &&
            result.fx.tgtCur === to.currency &&
            result.fx.source === 'static' &&
            result.fx.snapshot === to.updatedAt &&
            Number.isFinite(result.fx.rate) &&
            Math.abs(result.fx.rate - from.fxToUsd / to.fxToUsd) < 1e-9;
        const noSourceFxOk = noSourceThb.valid && noSourceThb.fx &&
            noSourceThb.fx.srcCur === 'THB' &&
            noSourceThb.fx.tgtCur === to.currency &&
            Number.isFinite(noSourceThb.fx.rate) &&
            Math.abs(noSourceThb.fx.rate - 1) < 1e-9;
        const thbOk = noSourceThb.valid &&
            noSourceThb.hasSource === false &&
            Number.isFinite(noSourceThb.fxSalaryTargetLocal) &&
            Math.abs(noSourceThb.fxSalaryTargetLocal - 100000) < 1 &&
            noSourceThb.savingsLocal === 0 &&
            noSourceThb.bufferMonths === 0;
        const invalidCurrencyOk = invalidCurrency.valid === false &&
            invalidCurrency.error === 'invalid_currency';

        // 汇率适配器：默认静态、缺币种返回 null 且不抛异常。
        const adapterFx = getFxRate(from.currency, to.currency, to.updatedAt);
        const adapterMissingSrc = getFxRate('XXX', to.currency);
        const adapterMissingTgt = getFxRate('USD', 'XXX');
        const fxAdapterOk = adapterFx.source === 'static' &&
            adapterFx.snapshot === to.updatedAt &&
            Number.isFinite(adapterFx.rate) &&
            Math.abs(adapterFx.rate - result.fx.rate) < 1e-12 &&
            adapterMissingSrc.rate === null &&
            adapterMissingTgt.rate === null &&
            adapterMissingSrc.source === 'static' &&
            adapterMissingTgt.source === 'static';

        function noInvalidNumbers(value) {
            if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
            if (typeof value === 'number') return Number.isFinite(value);
            if (typeof value !== 'object') return true;
            return Object.keys(value).every(function (key) {
                return noInvalidNumbers(value[key]);
            });
        }

        const numbersOk = noInvalidNumbers(result) &&
            noInvalidNumbers(deficit) &&
            noInvalidNumbers(noSource) &&
            noInvalidNumbers(noSourceThb);

        console.log('[NOMAD_ENGINE] manual check', {
            bO: bO,
            bT: bT,
            sO: sO,
            sT: sT,
            sEq: sEq,
            surplus: surplus,
            savingsRate: savingsRateExpected,
            purchasingPowerRatio: ratio,
            reverseRatio: reverse.valid ? reverse.purchasingPowerRatio : null,
            bufferMonths: result.bufferMonths,
            deficitRunwayMonths: deficit.valid ? deficit.runwayMonths : null,
            noSourceFxSalary: noSource.valid ? noSource.fxSalaryTargetLocal : null,
            noSourceBufferMonths: noSource.valid ? noSource.bufferMonths : null,
            noSourceThbFxSalary: noSourceThb.valid ? noSourceThb.fxSalaryTargetLocal : null,
            invalidCurrencyError: invalidCurrency.valid ? null : invalidCurrency.error,
            rankedTopSurplus: ranked.length ? ranked[0].surplusLocal : null,
            affordableCount: afford.affordable.length,
            overBudgetCount: afford.overBudget.length
        });

        if (deviations.length === 0 && repeatable && directionOk && ratioFinite &&
            deficitOk && zeroSavingsOk && noSourceOk && thbOk &&
            fxOk && noSourceFxOk && fxAdapterOk && invalidCurrencyOk && numbersOk &&
            rankOk && rankInvalidOk && affordOk && affordZeroOk && listsNumbersOk) {
            console.log('[NOMAD_ENGINE] self-check passed: budgets/formulas within 1%, repeatable, ratio direction, savings buffer/runway, currency map, fx structure/adapter, ranking and budget affordability verified.');
        } else {
            console.warn('[NOMAD_ENGINE] self-check failed', {
                deviations: deviations,
                repeatable: repeatable,
                directionOk: directionOk,
                ratioFinite: ratioFinite,
                deficitOk: deficitOk,
                zeroSavingsOk: zeroSavingsOk,
                noSourceOk: noSourceOk,
                thbOk: thbOk,
                fxOk: fxOk,
                noSourceFxOk: noSourceFxOk,
                fxAdapterOk: fxAdapterOk,
                invalidCurrencyOk: invalidCurrencyOk,
                numbersOk: numbersOk,
                rankOk: rankOk,
                rankInvalidOk: rankInvalidOk,
                affordOk: affordOk,
                affordZeroOk: affordZeroOk,
                listsNumbersOk: listsNumbersOk,
                reverseRatio: reverse.valid ? reverse.purchasingPowerRatio : null
            });
        }

        // 异步适配器默认关闭外部请求，必须回退静态口径。
        getFxRateAsync(from.currency, to.currency, to.updatedAt).then(function (value) {
            const asyncFallbackOk = value && value.source === 'static' &&
                Number.isFinite(value.rate) &&
                Math.abs(value.rate - result.fx.rate) < 1e-12;
            if (!asyncFallbackOk) {
                console.warn('[NOMAD_ENGINE] fx adapter async fallback check failed', value);
            }
        }).catch(function (error) {
            console.warn('[NOMAD_ENGINE] fx adapter async fallback threw unexpectedly', error);
        });
    })();
})();
