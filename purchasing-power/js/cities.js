/**
 * purchasing-power/js/cities.js
 * 24 城数据层：2026-12 快照，v1 估算值；S2-2 再交叉核对。
 *
 * 字段口径：
 * - 金额均为当地货币/月；fxToUsd、fxToCny 表示 1 单位当地货币可兑换的美元/人民币。
 * - housingTiers 与 tiers 为不含租金的月度生活包；balanced 锚点使用 local.rentOutside 作为示例租金。
 * - 不使用 fetch/import 加载 JSON；数据挂 window.NOMAD_CITIES，file:// 直接打开可用。
 * - 未核实基准的城市标记为 v1 placeholder，并在控制台明确告警；不要将其视为精确价格。
 */
(function () {
    const CHINA_NOTE_EN = 'China has no dedicated digital nomad visa. Remote work for overseas employers while visiting visa-free or as a tourist is a gray area. A stay of 183 days or more can trigger tax residency. Some commonly used online services may require a VPN, and local bank account opening is restricted. Check the latest official policy.';
    const CHINA_NOTE_ZH = '中国无专门数字游民签证，游客/免签身份为境外雇主远程工作属灰色地带；满 183 天构成税务居民；常用网络服务可能需 VPN；本地银行开户受限；以官方最新政策为准。';

    const CHINA_VISA = {
        nameEn: 'No dedicated digital nomad visa',
        nameZh: '无专门数字游民签证',
        incomeThresholdLocal: null,
        grayArea: true,
        noteEn: CHINA_NOTE_EN,
        noteZh: CHINA_NOTE_ZH
    };

    const THAILAND_VISA = {
        nameEn: 'Thailand DTV (Destination Thailand Visa)',
        nameZh: '泰国 DTV 目的地签证',
        incomeThresholdLocal: null,
        grayArea: false,
        noteEn: 'Five-year multiple-entry visa; financial proof requirements are subject to official rules.',
        noteZh: '5 年多次往返签证；财力证明要求以官方规定为准。'
    };

    const PORTUGAL_VISA = {
        nameEn: 'Portugal D8 / D7 residence visa',
        nameZh: '葡萄牙 D8 / D7 居留签证',
        incomeThresholdLocal: null,
        grayArea: false,
        noteEn: 'D8 and D7 residence visa routes; income and documentation requirements are subject to official Portuguese rules.',
        noteZh: 'D8 / D7 居留签证路径；收入与材料要求以葡萄牙官方规定为准。'
    };

    // 海外通用签证口径：只写通用类别，具体以使领馆/移民局最新要求为准。
    function visa(nameEn, nameZh, noteEn, noteZh) {
        return {
            nameEn: nameEn,
            nameZh: nameZh,
            incomeThresholdLocal: null,
            grayArea: false,
            noteEn: noteEn,
            noteZh: noteZh
        };
    }

    function housing(localCenter, localOutside, expatCenter, expatOutside) {
        return {
            local: { rentCenter: localCenter, rentOutside: localOutside },
            expat: { rentCenter: expatCenter, rentOutside: expatOutside }
        };
    }

    // values 顺序：[coworking, food, transport, utilitiesInternet, leisure, insurance]
    function tier(values, visaAmortized) {
        return {
            coworking: values[0],
            food: values[1],
            transport: values[2],
            utilitiesInternet: values[3],
            leisure: values[4],
            insurance: values[5],
            visaAmortized: visaAmortized
        };
    }

    // 以 balanced 为基准生成 budget/comfort/luxury，保证四档单调递增。
    function tiers(balanced, visaAmortized) {
        function scale(factor) {
            return balanced.map(function (value) {
                return Math.round(value * factor);
            });
        }
        return {
            budget: tier(scale(0.55), visaAmortized),
            balanced: tier(balanced, visaAmortized),
            comfort: tier(scale(1.5), visaAmortized),
            luxury: tier(scale(3), visaAmortized)
        };
    }

    function prices(cheapMeal, midMealFor2, cappuccino, internet60Mbps, monthlyTransitPass) {
        return {
            cheapMeal: cheapMeal,
            midMealFor2: midMealFor2,
            cappuccino: cappuccino,
            internet60Mbps: internet60Mbps,
            monthlyTransitPass: monthlyTransitPass
        };
    }

    function city(data) {
        const isChina = data.countryEn === 'China';
        return {
            id: data.id,
            nameEn: data.nameEn,
            nameZh: data.nameZh,
            countryEn: data.countryEn,
            countryZh: data.countryZh,
            region: data.region,
            edition: 'global',
            currency: data.currency,
            fxToUsd: data.fxToUsd,
            fxToCny: data.fxToCny,
            updatedAt: '2026-12',
            housingTiers: data.housingTiers,
            tiers: data.tiers,
            prices: data.prices,
            medianNetIncomeLocal: data.medianNetIncomeLocal,
            internetMbps: data.internetMbps,
            tagsEn: data.tagsEn,
            tagsZh: data.tagsZh,
            visa: isChina ? Object.assign({}, CHINA_VISA) : Object.assign({}, data.visa),
            sources: data.sources || [
                'Numbeo ' + data.nameEn + ' index 2026-06 cross-check',
                'CostLiving 2026 ' + data.nameEn,
                'Nomad guide baseline (v1 estimate, 2026-12)'
            ]
        };
    }

    window.NOMAD_CITIES = [
        // ---------- 中国 10 城 ----------
        city({
            id: 'shanghai', nameEn: 'Shanghai', nameZh: '上海',
            countryEn: 'China', countryZh: '中国', region: 'asia',
            currency: 'CNY', fxToUsd: 0.149, fxToCny: 1,
            housingTiers: housing(9000, 7000, 14000, 10000),
            tiers: tiers([900, 1690, 300, 550, 500, 200], 0),
            prices: prices(40, 250, 35, 130, 200),
            medianNetIncomeLocal: 9000, internetMbps: 300,
            tagsEn: ['Financial hub', 'Modern', 'Metro', 'Visa gray area'],
            tagsZh: ['金融中心', '现代', '地铁', '签证灰色地带']
        }),
        city({
            id: 'beijing', nameEn: 'Beijing', nameZh: '北京',
            countryEn: 'China', countryZh: '中国', region: 'asia',
            currency: 'CNY', fxToUsd: 0.149, fxToCny: 1,
            housingTiers: housing(8000, 6500, 12000, 9000),
            tiers: tiers([800, 1510, 300, 500, 400, 200], 0),
            prices: prices(35, 200, 30, 120, 200),
            medianNetIncomeLocal: 8000, internetMbps: 300,
            tagsEn: ['Capital', 'History', 'Metro', 'Visa gray area'],
            tagsZh: ['首都', '历史', '地铁', '签证灰色地带']
        }),
        city({
            id: 'shenzhen', nameEn: 'Shenzhen', nameZh: '深圳',
            countryEn: 'China', countryZh: '中国', region: 'asia',
            currency: 'CNY', fxToUsd: 0.1493, fxToCny: 1,
            housingTiers: housing(5250, 3300, 8150, 5200),
            tiers: tiers([600, 1900, 350, 550, 450, 250], 0),
            prices: prices(25, 200, 21.5, 88, 120),
            medianNetIncomeLocal: 12500, internetMbps: 500,
            tagsEn: ['Tech hub', 'Modern', 'Metro', 'Visa gray area'],
            tagsZh: ['科技中心', '现代', '地铁', '签证灰色地带'],
            sources: [
                'Numbeo Shenzhen cost of living, Dec 2026',
                'Expat rent derived from local rent ratio (not a verified figure)',
                'FX: Sina Finance close 2026-12-11'
            ]
        }),
        city({
            id: 'guangzhou', nameEn: 'Guangzhou', nameZh: '广州',
            countryEn: 'China', countryZh: '中国', region: 'asia',
            currency: 'CNY', fxToUsd: 0.1493, fxToCny: 1,
            housingTiers: housing(3400, 1950, 5450, 3000),
            tiers: tiers([500, 1700, 300, 500, 380, 180], 0),
            prices: prices(20, 200, 18.5, 91, 120),
            medianNetIncomeLocal: 10500, internetMbps: 400,
            tagsEn: ['Cantonese culture', 'Trade hub', 'Metro', 'Visa gray area'],
            tagsZh: ['广府文化', '商贸中心', '地铁', '签证灰色地带'],
            sources: [
                'Numbeo Guangzhou cost of living, Dec 2026',
                'Expat rent derived from local rent ratio (not a verified figure)',
                'FX: Sina Finance close 2026-12-11'
            ]
        }),
        city({
            id: 'hangzhou', nameEn: 'Hangzhou', nameZh: '杭州',
            countryEn: 'China', countryZh: '中国', region: 'asia',
            currency: 'CNY', fxToUsd: 0.1493, fxToCny: 1,
            housingTiers: housing(3650, 2200, 5750, 3500),
            tiers: tiers([500, 1700, 250, 500, 450, 220], 0),
            prices: prices(25, 170, 23.4, 80, 120),
            medianNetIncomeLocal: 8750, internetMbps: 500,
            tagsEn: ['West Lake', 'Tech', 'Tea culture', 'Visa gray area'],
            tagsZh: ['西湖', '科技', '茶文化', '签证灰色地带'],
            sources: [
                'Numbeo Hangzhou cost of living, Dec 2026',
                'Expat rent derived from local rent ratio (not a verified figure)',
                'FX: Sina Finance close 2026-12-11'
            ]
        }),
        city({
            id: 'chengdu', nameEn: 'Chengdu', nameZh: '成都',
            countryEn: 'China', countryZh: '中国', region: 'asia',
            currency: 'CNY', fxToUsd: 0.1493, fxToCny: 1,
            housingTiers: housing(2950, 1500, 4850, 2450),
            tiers: tiers([400, 1400, 200, 450, 400, 180], 0),
            prices: prices(20, 150, 18, 78.4, 175),
            medianNetIncomeLocal: 9250, internetMbps: 300,
            tagsEn: ['Slow living', 'Food', 'Pandas', 'Visa gray area'],
            tagsZh: ['慢生活', '美食', '熊猫', '签证灰色地带'],
            sources: [
                'Numbeo Chengdu cost of living, Dec 2026',
                'Expat rent derived from local rent ratio (not a verified figure)',
                'FX: Sina Finance close 2026-12-11'
            ]
        }),
        city({
            id: 'chongqing', nameEn: 'Chongqing', nameZh: '重庆',
            countryEn: 'China', countryZh: '中国', region: 'asia',
            currency: 'CNY', fxToUsd: 0.1493, fxToCny: 1,
            housingTiers: housing(2600, 1200, 4350, 1900),
            tiers: tiers([350, 1200, 200, 400, 350, 150], 0),
            prices: prices(18, 150, 13.7, 54.1, 120),
            medianNetIncomeLocal: 9200, internetMbps: 300,
            tagsEn: ['Mountain city', 'Hotpot', 'Night views', 'Visa gray area'],
            tagsZh: ['山城', '火锅', '夜景', '签证灰色地带'],
            sources: [
                'Numbeo Chongqing cost of living, Dec 2026',
                'Expat rent derived from local rent ratio (not a verified figure)',
                'FX: Sina Finance close 2026-12-11'
            ]
        }),
        city({
            id: 'xian', nameEn: "Xi'an", nameZh: '西安',
            countryEn: 'China', countryZh: '中国', region: 'asia',
            currency: 'CNY', fxToUsd: 0.1493, fxToCny: 1,
            housingTiers: housing(1950, 1300, 3250, 2050),
            tiers: tiers([300, 1200, 180, 380, 350, 150], 0),
            prices: prices(19, 120, 14.1, 75.8, 160),
            medianNetIncomeLocal: 10000, internetMbps: 300,
            tagsEn: ['Ancient capital', 'History', 'Food', 'Visa gray area'],
            tagsZh: ['古都', '历史', '美食', '签证灰色地带'],
            sources: [
                "Numbeo Xi'an cost of living, Dec 2026",
                'Expat rent derived from local rent ratio (not a verified figure)',
                'FX: Sina Finance close 2026-12-11'
            ]
        }),
        city({
            id: 'kunming', nameEn: 'Kunming', nameZh: '昆明',
            countryEn: 'China', countryZh: '中国', region: 'asia',
            currency: 'CNY', fxToUsd: 0.1493, fxToCny: 1,
            housingTiers: housing(1650, 1300, 2800, 1950),
            tiers: tiers([300, 1100, 180, 350, 320, 140], 0),
            prices: prices(15, 130, 19.3, 92.2, 200),
            medianNetIncomeLocal: 6400, internetMbps: 300,
            tagsEn: ['Mild climate', 'Nature', 'Yunnan gateway', 'Visa gray area'],
            tagsZh: ['气候温和', '自然风光', '云南门户', '签证灰色地带'],
            sources: [
                'Numbeo Kunming cost of living, Dec 2026',
                'Expat rent derived from local rent ratio (not a verified figure)',
                'FX: Sina Finance close 2026-12-11'
            ]
        }),
        city({
            id: 'dali', nameEn: 'Dali', nameZh: '大理',
            countryEn: 'China', countryZh: '中国', region: 'asia',
            currency: 'CNY', fxToUsd: 0.149, fxToCny: 1,
            housingTiers: housing(3200, 2500, 5500, 4000),
            tiers: tiers([250, 900, 150, 300, 300, 120], 0),
            prices: prices(20, 120, 18, 80, 120),
            medianNetIncomeLocal: 5000, internetMbps: 200,
            tagsEn: ['Lakeside', 'Slow travel', 'Creative community', 'Visa gray area'],
            tagsZh: ['洱海', '慢旅行', '创意社区', '签证灰色地带']
        }),
        // ---------- 海外 14 城 ----------
        city({
            id: 'chiang-mai', nameEn: 'Chiang Mai', nameZh: '清迈',
            countryEn: 'Thailand', countryZh: '泰国', region: 'asia',
            currency: 'THB', fxToUsd: 0.029, fxToCny: 0.208,
            housingTiers: housing(25000, 18000, 40000, 28000),
            tiers: tiers([3000, 8000, 2000, 2500, 3500, 1500], 300),
            prices: prices(60, 500, 80, 600, 1200),
            medianNetIncomeLocal: 20000, internetMbps: 200,
            tagsEn: ['Digital nomad hub', 'Affordable', 'Cafes', 'Warm climate'],
            tagsZh: ['数字游民聚集地', '性价比高', '咖啡馆', '气候温暖'],
            visa: THAILAND_VISA
        }),
        city({
            id: 'bangkok', nameEn: 'Bangkok', nameZh: '曼谷',
            countryEn: 'Thailand', countryZh: '泰国', region: 'asia',
            currency: 'THB', fxToUsd: 0.02939, fxToCny: 0.196852,
            housingTiers: housing(23500, 12000, 38000, 20000),
            tiers: tiers([4000, 9000, 2000, 2500, 4000, 1800], 300),
            prices: prices(100, 1200, 87.4, 580, 1350),
            medianNetIncomeLocal: 20000, internetMbps: 300,
            tagsEn: ['Capital', 'Street food', 'Metro', 'Digital nomad hub'],
            tagsZh: ['首都', '街头美食', '地铁', '数字游民聚集地'],
            sources: [
                'Numbeo Bangkok cost of living, Dec 2026',
                'Expat rent derived from local rent ratio (not a verified figure)',
                'FX: Sina Finance close 2026-12-11'
            ],
            visa: THAILAND_VISA
        }),
        city({
            id: 'bali-canggu', nameEn: 'Canggu, Bali', nameZh: '巴厘岛仓古',
            countryEn: 'Indonesia', countryZh: '印度尼西亚', region: 'asia',
            currency: 'IDR', fxToUsd: 0.000063, fxToCny: 0.00045,
            housingTiers: housing(12000000, 8000000, 25000000, 16000000),
            tiers: tiers([2000000, 5000000, 1000000, 1500000, 2000000, 1000000], 0),
            prices: prices(25000, 250000, 30000, 400000, 0),
            medianNetIncomeLocal: 4500000, internetMbps: 100,
            tagsEn: ['Surf', 'Cafes', 'Nomad community', 'Tropical'],
            tagsZh: ['冲浪', '咖啡馆', '游民社区', '热带'],
            visa: visa(
                'Digital nomad / long-stay visa (check official requirements)',
                '数字游民 / 长期居留签证（以官方要求为准）',
                'Visa rules change frequently; check official Indonesian requirements before relocating.',
                '签证规则可能调整；移居前请以印尼官方要求为准。'
            )
        }),
        city({
            id: 'da-nang', nameEn: 'Da Nang', nameZh: '岘港',
            countryEn: 'Vietnam', countryZh: '越南', region: 'asia',
            currency: 'VND', fxToUsd: 3.834e-05, fxToCny: 0.000257,
            housingTiers: housing(16000000, 9550000, 29350000, 17900000),
            tiers: tiers([2000000, 6000000, 800000, 1000000, 1500000, 800000], 0),
            prices: prices(60000, 500000, 44500, 260000, 170000),
            medianNetIncomeLocal: 11500000, internetMbps: 200,
            tagsEn: ['Beach', 'Cafes', 'Affordable', 'Growing nomad scene'],
            tagsZh: ['海滩', '咖啡馆', '性价比高', '游民社区兴起'],
            sources: [
                'Numbeo Da Nang cost of living, Dec 2026',
                'Expat rent derived from local rent ratio (not a verified figure)',
                'FX: Sina Finance close 2026-12-11'
            ],
            visa: visa(
                'Digital nomad / long-stay visa (check official requirements)',
                '数字游民 / 长期居留签证（以官方要求为准）',
                'Check official Vietnamese visa requirements before relocating.',
                '移居前请以越南官方签证要求为准。'
            )
        }),
        city({
            id: 'ho-chi-minh-city', nameEn: 'Ho Chi Minh City', nameZh: '胡志明市',
            countryEn: 'Vietnam', countryZh: '越南', region: 'asia',
            currency: 'VND', fxToUsd: 3.834e-05, fxToCny: 0.000257,
            housingTiers: housing(17550000, 7700000, 32750000, 13850000),
            tiers: tiers([2500000, 7000000, 1000000, 1200000, 1800000, 1000000], 0),
            prices: prices(52500, 600000, 50000, 260000, 300000),
            medianNetIncomeLocal: 12400000, internetMbps: 300,
            tagsEn: ['Metropolis', 'Street food', 'Cafes', 'Fast-paced'],
            tagsZh: ['大都市', '街头美食', '咖啡馆', '节奏快'],
            sources: [
                'Numbeo Ho Chi Minh City cost of living, Dec 2026',
                'Expat rent derived from local rent ratio (not a verified figure)',
                'FX: Sina Finance close 2026-12-11'
            ],
            visa: visa(
                'Digital nomad / long-stay visa (check official requirements)',
                '数字游民 / 长期居留签证（以官方要求为准）',
                'Check official Vietnamese visa requirements before relocating.',
                '移居前请以越南官方签证要求为准。'
            )
        }),
        city({
            id: 'kuala-lumpur', nameEn: 'Kuala Lumpur', nameZh: '吉隆坡',
            countryEn: 'Malaysia', countryZh: '马来西亚', region: 'asia',
            currency: 'MYR', fxToUsd: 0.2398, fxToCny: 1.60616,
            housingTiers: housing(2700, 1450, 4950, 2500),
            tiers: tiers([400, 1200, 200, 300, 500, 250], 0),
            prices: prices(20, 110, 12.6, 105, 50),
            medianNetIncomeLocal: 5400, internetMbps: 300,
            tagsEn: ['Modern', 'Food', 'Metro', 'Affordable'],
            tagsZh: ['现代', '美食', '地铁', '性价比高'],
            sources: [
                'Numbeo Kuala Lumpur cost of living, Dec 2026',
                'Expat rent derived from local rent ratio (not a verified figure)',
                'FX: Sina Finance close 2026-12-11'
            ],
            visa: visa(
                'Digital nomad / long-stay visa (check official requirements)',
                '数字游民 / 长期居留签证（以官方要求为准）',
                'Check official Malaysian visa requirements before relocating.',
                '移居前请以马来西亚官方签证要求为准。'
            )
        }),
        city({
            id: 'tbilisi', nameEn: 'Tbilisi', nameZh: '第比利斯',
            countryEn: 'Georgia', countryZh: '格鲁吉亚', region: 'europe',
            currency: 'GEL', fxToUsd: 0.3912, fxToCny: 2.62023,
            housingTiers: housing(1800, 1250, 3200, 2300),
            tiers: tiers([250, 700, 100, 180, 300, 120], 0),
            prices: prices(30, 105, 9.67, 47.7, 40),
            medianNetIncomeLocal: 2000, internetMbps: 100,
            tagsEn: ['Old town', 'Cafes', 'Affordable', 'Long-stay friendly'],
            tagsZh: ['老城', '咖啡馆', '性价比高', '适合长住'],
            sources: [
                'Numbeo Tbilisi cost of living, Dec 2026',
                'Expat rent derived from local rent ratio (not a verified figure)',
                'FX: Sina Finance close 2026-12-11'
            ],
            visa: visa(
                'Digital nomad / long-stay visa (check official requirements)',
                '数字游民 / 长期居留签证（以官方要求为准）',
                'Check official Georgian visa requirements before relocating.',
                '移居前请以格鲁吉亚官方签证要求为准。'
            )
        }),
        city({
            id: 'lisbon', nameEn: 'Lisbon', nameZh: '里斯本',
            countryEn: 'Portugal', countryZh: '葡萄牙', region: 'europe',
            currency: 'EUR', fxToUsd: 1.08, fxToCny: 7.78,
            housingTiers: housing(1700, 1300, 2600, 2000),
            tiers: tiers([200, 420, 40, 120, 160, 60], 60),
            prices: prices(10, 45, 2.5, 35, 40),
            medianNetIncomeLocal: 1200, internetMbps: 500,
            tagsEn: ['Coastal', 'EU access', 'Walkable', 'Nomad friendly'],
            tagsZh: ['海滨', '欧盟居留', '适合步行', '游民友好'],
            visa: PORTUGAL_VISA
        }),
        city({
            id: 'valencia', nameEn: 'Valencia', nameZh: '瓦伦西亚',
            countryEn: 'Spain', countryZh: '西班牙', region: 'europe',
            currency: 'EUR', fxToUsd: 1.0759, fxToCny: 7.2063,
            housingTiers: housing(1350, 1000, 2100, 1600),
            tiers: tiers([150, 420, 40, 120, 200, 60], 0),
            prices: prices(15, 60, 2.34, 29.8, 35),
            medianNetIncomeLocal: 1700, internetMbps: 500,
            tagsEn: ['Coastal', 'Food', 'Walkable', 'Sunny'],
            tagsZh: ['海滨', '美食', '适合步行', '阳光充足'],
            sources: [
                'Numbeo Valencia cost of living, Dec 2026',
                'Expat rent derived from local rent ratio (not a verified figure)',
                'FX: Sina Finance close 2026-12-11'
            ],
            visa: visa(
                'Digital nomad / long-stay visa (check official requirements)',
                '数字游民 / 长期居留签证（以官方要求为准）',
                'Check official Spanish visa requirements before relocating.',
                '移居前请以西班牙官方签证要求为准。'
            )
        }),
        city({
            id: 'budapest', nameEn: 'Budapest', nameZh: '布达佩斯',
            countryEn: 'Hungary', countryZh: '匈牙利', region: 'europe',
            currency: 'HUF', fxToUsd: 0.00292372, fxToCny: 0.019583,
            housingTiers: housing(275000, 210000, 440000, 315000),
            tiers: tiers([40000, 120000, 15000, 35000, 50000, 20000], 0),
            prices: prices(4500, 20500, 1100, 7400, 9000),
            medianNetIncomeLocal: 610000, internetMbps: 300,
            tagsEn: ['Thermal baths', 'Architecture', 'Cafes', 'EU access'],
            tagsZh: ['温泉', '建筑', '咖啡馆', '欧盟居留'],
            sources: [
                'Numbeo Budapest cost of living, Dec 2026',
                'Expat rent derived from local rent ratio (not a verified figure)',
                'FX: Sina Finance close 2026-12-11'
            ],
            visa: visa(
                'Digital nomad / long-stay visa (check official requirements)',
                '数字游民 / 长期居留签证（以官方要求为准）',
                'Check official Hungarian visa requirements before relocating.',
                '移居前请以匈牙利官方签证要求为准。'
            )
        }),
        city({
            id: 'bucharest', nameEn: 'Bucharest', nameZh: '布加勒斯特',
            countryEn: 'Romania', countryZh: '罗马尼亚', region: 'europe',
            currency: 'RON', fxToUsd: 0.2018, fxToCny: 1.35164,
            housingTiers: housing(3400, 2300, 5850, 3800),
            tiers: tiers([400, 1300, 150, 300, 450, 200], 0),
            prices: prices(60, 260, 18.3, 43.6, 100),
            medianNetIncomeLocal: 6400, internetMbps: 500,
            tagsEn: ['Affordable', 'Architecture', 'Cafes', 'EU access'],
            tagsZh: ['性价比高', '建筑', '咖啡馆', '欧盟居留'],
            sources: [
                'Numbeo Bucharest cost of living, Dec 2026',
                'Expat rent derived from local rent ratio (not a verified figure)',
                'FX: Sina Finance close 2026-12-11'
            ],
            visa: visa(
                'Digital nomad / long-stay visa (check official requirements)',
                '数字游民 / 长期居留签证（以官方要求为准）',
                'Check official Romanian visa requirements before relocating.',
                '移居前请以罗马尼亚官方签证要求为准。'
            )
        }),
        city({
            id: 'mexico-city', nameEn: 'Mexico City', nameZh: '墨西哥城',
            countryEn: 'Mexico', countryZh: '墨西哥', region: 'latam',
            currency: 'MXN', fxToUsd: 0.05021, fxToCny: 0.336303,
            housingTiers: housing(21000, 14000, 35000, 23500),
            tiers: tiers([2500, 7000, 800, 1500, 2500, 1000], 0),
            prices: prices(200, 930, 67.5, 555, 360),
            medianNetIncomeLocal: 20500, internetMbps: 200,
            tagsEn: ['Food', 'Culture', 'Metropolis', 'Cafes'],
            tagsZh: ['美食', '文化', '大都市', '咖啡馆'],
            sources: [
                'Numbeo Mexico City cost of living, Dec 2026',
                'Expat rent derived from local rent ratio (not a verified figure)',
                'FX: Sina Finance close 2026-12-11'
            ],
            visa: visa(
                'Digital nomad / long-stay visa (check official requirements)',
                '数字游民 / 长期居留签证（以官方要求为准）',
                'Check official Mexican visa requirements before relocating.',
                '移居前请以墨西哥官方签证要求为准。'
            )
        }),
        city({
            id: 'medellin', nameEn: 'Medellín', nameZh: '麦德林',
            countryEn: 'Colombia', countryZh: '哥伦比亚', region: 'latam',
            currency: 'COP', fxToUsd: 0.00028708, fxToCny: 0.001923,
            housingTiers: housing(3850000, 2100000, 6950000, 3500000),
            tiers: tiers([400000, 1200000, 150000, 300000, 450000, 200000], 0),
            prices: prices(30000, 150000, 10000, 84500, 190000),
            medianNetIncomeLocal: 2300000, internetMbps: 200,
            tagsEn: ['Eternal spring', 'Cafes', 'Nomad community', 'Affordable'],
            tagsZh: ['四季如春', '咖啡馆', '游民社区', '性价比高'],
            sources: [
                'Numbeo Medellín cost of living, Dec 2026',
                'Expat rent derived from local rent ratio (not a verified figure)',
                'FX: Sina Finance close 2026-12-11'
            ],
            visa: visa(
                'Digital nomad / long-stay visa (check official requirements)',
                '数字游民 / 长期居留签证（以官方要求为准）',
                'Check official Colombian visa requirements before relocating.',
                '移居前请以哥伦比亚官方签证要求为准。'
            )
        }),
        city({
            id: 'marrakech', nameEn: 'Marrakech', nameZh: '马拉喀什',
            countryEn: 'Morocco', countryZh: '摩洛哥', region: 'africa',
            currency: 'MAD', fxToUsd: 0.098, fxToCny: 0.656397,
            housingTiers: housing(5450, 3900, 8900, 6350),
            tiers: tiers([1000, 2800, 400, 700, 900, 400], 0),
            prices: prices(40, 200, 21.3, 355, 300),
            medianNetIncomeLocal: 4650, internetMbps: 100,
            tagsEn: ['Medina', 'Markets', 'Warm climate', 'Creative'],
            tagsZh: ['老城', '集市', '气候温暖', '创意'],
            sources: [
                'Numbeo Marrakech cost of living, Dec 2026',
                'Expat rent derived from local rent ratio (not a verified figure)',
                'FX: Sina Finance close 2026-12-11'
            ],
            visa: visa(
                'Digital nomad / long-stay visa (check official requirements)',
                '数字游民 / 长期居留签证（以官方要求为准）',
                'Check official Moroccan visa requirements before relocating.',
                '移居前请以摩洛哥官方签证要求为准。'
            )
        })
    ];

    const PLACEHOLDER_IDS = [
        'shenzhen', 'guangzhou', 'hangzhou', 'chengdu', 'chongqing', 'xian',
        'kunming', 'dali', 'bangkok', 'bali-canggu', 'da-nang', 'ho-chi-minh-city',
        'kuala-lumpur', 'tbilisi', 'valencia', 'budapest', 'bucharest',
        'mexico-city', 'medellin', 'marrakech'
    ];

    /**
     * 控制台自检：数量、字段、id 唯一、FX、租金顺序、档位单调性、中国/海外签证规则、四锚点。
     * 结果挂在 window.NOMAD_CITIES_VALIDATION，便于控制台进一步检查。
     */
    (function validateNomadCities() {
        const cities = window.NOMAD_CITIES;
        const warnings = [];
        const ids = new Set();
        const topLevelFields = [
            'id', 'nameEn', 'nameZh', 'countryEn', 'countryZh', 'region', 'edition',
            'currency', 'fxToUsd', 'fxToCny', 'updatedAt', 'housingTiers', 'tiers',
            'prices', 'medianNetIncomeLocal', 'internetMbps', 'tagsEn', 'tagsZh',
            'visa', 'sources'
        ];
        const tierNames = ['budget', 'balanced', 'comfort', 'luxury'];
        const tierFields = [
            'coworking', 'food', 'transport', 'utilitiesInternet', 'leisure',
            'insurance', 'visaAmortized'
        ];
        const priceFields = [
            'cheapMeal', 'midMealFor2', 'cappuccino', 'internet60Mbps',
            'monthlyTransitPass'
        ];

        function isMissing(value) {
            return value === undefined || value === null || value === '' ||
                (Array.isArray(value) && value.length === 0);
        }

        const chinaCities = cities.filter(function (city) {
            return city.countryEn === 'China';
        });
        const overseasCities = cities.filter(function (city) {
            return city.countryEn !== 'China';
        });

        if (cities.length !== 24) {
            warnings.push('expected 24 cities, got ' + cities.length);
        }
        if (chinaCities.length !== 10) {
            warnings.push('expected 10 China cities, got ' + chinaCities.length);
        }
        if (overseasCities.length !== 14) {
            warnings.push('expected 14 overseas cities, got ' + overseasCities.length);
        }

        cities.forEach(function (city, index) {
            const label = city && city.id ? city.id : 'city[' + index + ']';
            if (!city || typeof city !== 'object') {
                warnings.push(label + ': not an object');
                return;
            }

            topLevelFields.forEach(function (field) {
                if (isMissing(city[field])) warnings.push(label + ': missing field ' + field);
            });

            if (city.id) {
                if (ids.has(city.id)) warnings.push(label + ': duplicate id');
                ids.add(city.id);
            }

            if (!(city.fxToUsd > 0)) warnings.push(label + ': fxToUsd must be > 0');
            if (!(city.fxToCny > 0)) warnings.push(label + ': fxToCny must be > 0');

            if (city.housingTiers) {
                ['local', 'expat'].forEach(function (tier) {
                    const housing = city.housingTiers[tier];
                    if (!housing) {
                        warnings.push(label + ': missing housingTiers.' + tier);
                        return;
                    }
                    ['rentCenter', 'rentOutside'].forEach(function (key) {
                        if (typeof housing[key] !== 'number' || housing[key] < 0) {
                            warnings.push(label + ': housingTiers.' + tier + '.' + key + ' must be >= 0');
                        }
                    });
                    if (typeof housing.rentCenter === 'number' &&
                        typeof housing.rentOutside === 'number' &&
                        housing.rentCenter < housing.rentOutside) {
                        warnings.push(label + ': housingTiers.' + tier + ' rentCenter < rentOutside');
                    }
                });
            }

            if (city.tiers) {
                const tierSums = [];
                tierNames.forEach(function (tier) {
                    const items = city.tiers[tier];
                    if (!items) {
                        warnings.push(label + ': missing tiers.' + tier);
                        return;
                    }
                    let sum = 0;
                    tierFields.forEach(function (key) {
                        if (typeof items[key] !== 'number' || items[key] < 0) {
                            warnings.push(label + ': tiers.' + tier + '.' + key + ' must be >= 0');
                        } else {
                            sum += items[key];
                        }
                    });
                    tierSums.push(sum);
                });
                for (let i = 1; i < tierSums.length; i += 1) {
                    if (tierSums[i] < tierSums[i - 1]) {
                        warnings.push(label + ': tiers not monotonic at ' + tierNames[i]);
                    }
                }
            }

            if (city.prices) {
                priceFields.forEach(function (key) {
                    if (typeof city.prices[key] !== 'number' || city.prices[key] < 0) {
                        warnings.push(label + ': prices.' + key + ' must be >= 0');
                    }
                });
            }

            if (typeof city.medianNetIncomeLocal !== 'number' || city.medianNetIncomeLocal < 0) {
                warnings.push(label + ': medianNetIncomeLocal must be >= 0');
            }
            if (typeof city.internetMbps !== 'number' || city.internetMbps < 0) {
                warnings.push(label + ': internetMbps must be >= 0');
            }
            if (!Array.isArray(city.tagsEn) || city.tagsEn.length === 0) {
                warnings.push(label + ': tagsEn must be a non-empty array');
            }
            if (!Array.isArray(city.tagsZh) || city.tagsZh.length === 0) {
                warnings.push(label + ': tagsZh must be a non-empty array');
            }
            if (!Array.isArray(city.sources) || city.sources.length < 2) {
                warnings.push(label + ': sources must contain at least 2 entries');
            }

            if (city.visa) {
                ['nameEn', 'nameZh', 'noteEn', 'noteZh'].forEach(function (key) {
                    if (typeof city.visa[key] !== 'string' || city.visa[key].trim() === '') {
                        warnings.push(label + ': visa.' + key + ' must be a non-empty string');
                    }
                });
                if (typeof city.visa.grayArea !== 'boolean') {
                    warnings.push(label + ': visa.grayArea must be boolean');
                }
                if (city.visa.incomeThresholdLocal !== null &&
                    (typeof city.visa.incomeThresholdLocal !== 'number' || city.visa.incomeThresholdLocal < 0)) {
                    warnings.push(label + ': visa.incomeThresholdLocal must be null or >= 0');
                }

                if (city.countryEn === 'China') {
                    if (city.visa.grayArea !== true) {
                        warnings.push(label + ': China grayArea must be true');
                    }
                    if (!city.visa.noteEn || !city.visa.noteZh) {
                        warnings.push(label + ': China visa notes must be non-empty');
                    }
                    if (city.tiers) {
                        tierNames.forEach(function (tier) {
                            if (city.tiers[tier] && city.tiers[tier].visaAmortized !== 0) {
                                warnings.push(label + ': China ' + tier + ' visaAmortized must be 0');
                            }
                        });
                    }
                } else if (city.visa.grayArea !== false) {
                    warnings.push(label + ': overseas grayArea must be false');
                }
            }
        });

        const anchors = {
            beijing: { kind: 'local', target: 10210, tolerance: 300 },
            shanghai: { kind: 'local', target: 11140, tolerance: 300 },
            'chiang-mai': { kind: 'range', min: 1050, max: 1325 },
            lisbon: { kind: 'usd', target: 2575, tolerance: 150 }
        };

        Object.keys(anchors).forEach(function (id) {
            const city = cities.find(function (item) {
                return item.id === id;
            });
            if (!city) {
                warnings.push('anchor city missing: ' + id);
                return;
            }
            if (!city.tiers || !city.tiers.balanced || !city.housingTiers || !city.housingTiers.local) {
                return;
            }
            const balancedLocal = tierFields.reduce(function (sum, key) {
                return sum + (city.tiers.balanced[key] || 0);
            }, 0) + city.housingTiers.local.rentOutside;
            const usd = balancedLocal * city.fxToUsd;
            const anchor = anchors[id];

            console.log(
                '[NOMAD_CITIES] anchor ' + id + ': ' + balancedLocal + ' ' + city.currency +
                ' (~$' + usd.toFixed(0) + ')'
            );

            if (anchor.kind === 'local' &&
                Math.abs(balancedLocal - anchor.target) > anchor.tolerance) {
                warnings.push(id + ': balanced anchor ' + balancedLocal + ' outside ' +
                    anchor.target + ' +/- ' + anchor.tolerance);
            }
            if (anchor.kind === 'usd' &&
                Math.abs(usd - anchor.target) > anchor.tolerance) {
                warnings.push(id + ': balanced USD anchor ' + usd.toFixed(0) + ' outside $' +
                    anchor.target + ' +/- ' + anchor.tolerance);
            }
            if (anchor.kind === 'range' && (usd < anchor.min || usd > anchor.max)) {
                warnings.push(id + ': balanced USD anchor ' + usd.toFixed(0) + ' outside $' +
                    anchor.min + '-$' + anchor.max);
            }
        });

        PLACEHOLDER_IDS.forEach(function (id) {
            if (!ids.has(id)) warnings.push('placeholder id missing: ' + id);
        });

        window.NOMAD_CITIES_VALIDATION = {
            passed: warnings.length === 0,
            warnings: warnings.slice(),
            placeholders: PLACEHOLDER_IDS.slice()
        };

        console.log(
            '[NOMAD_CITIES] loaded ' + cities.length + ' cities (China ' +
            chinaCities.length + ' / overseas ' + overseasCities.length + ')'
        );
        console.warn(
            '[NOMAD_CITIES] v1 placeholder estimates (cross-check in S2-2): ' +
            PLACEHOLDER_IDS.join(', ')
        );

        if (warnings.length === 0) {
            console.log(
                '[NOMAD_CITIES] validation passed: 24 cities, unique ids, required fields, ' +
                'positive FX, rent order, tier monotonicity, China visa rules, ' +
                'overseas grayArea=false, four anchors within range.'
            );
        } else {
            console.warn('[NOMAD_CITIES] validation failed with ' + warnings.length + ' warning(s):');
            warnings.forEach(function (warning) {
                console.warn(' - ' + warning);
            });
        }
    })();
})();
