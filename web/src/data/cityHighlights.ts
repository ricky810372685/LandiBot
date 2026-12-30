import type { ExploreCard } from '../types/landi.ts';

type CityStop = [id: string, title: string, subtitle: string, area: string, duration: string, description: string];

// Small, destination-specific discovery sets. Durations are planning estimates.
// Photos depict these actual places, with source and reuse terms below.
const cities: Array<{ aliases: string[]; regions: string[]; stops: CityStop[] }> = [
  { regions: ['日本', 'japan', 'jp'], aliases: ['东京', '東京', 'tokyo'], stops: [
    ['tokyo-sensoji', '浅草寺与仲见世', '从雷门走入浅草，在寺院与商店街之间慢慢看', '东京 · 台东区浅草', '90–120 分钟', '适合第一次来东京、喜欢寺院与街区散步的人。可把参拜与周边商店分开安排，具体店铺营业和入内规则待确认。'],
    ['tokyo-meiji', '明治神宫林间参道', '穿过树荫与鸟居，在大都市里留一段安静步行', '东京 · 涩谷区代代木', '75–100 分钟', '适合想用林间散步调节城市节奏的人。与原宿街区可作不同风格的组合，参拜、庭园和其他设施的开放安排分别确认。'],
  ] },
  { regions: ['中国', 'china', 'cn'], aliases: ['上海', 'shanghai'], stops: [
    ['shanghai-bund', '外滩滨江散步', '沿黄浦江看历史建筑与对岸天际线', '上海 · 黄浦区外滩', '60–90 分钟', '适合喜欢城市建筑与江景的人。可按体力选择一段滨江步道，灯光、天气和现场人流可能影响观看感受。'],
    ['shanghai-yuyuan', '豫园园林慢游', '从假山、漏窗与池水中，看江南园林的层次', '上海 · 黄浦区豫园', '90–120 分钟', '适合喜欢传统园林与建筑细节的人。园林参观与周边商街是不同内容，票务、预约及开放信息以出行时的公告为准。'],
  ] },
  { regions: ['法国', 'france', 'fr'], aliases: ['巴黎', 'paris'], stops: [
    ['paris-eiffel', '埃菲尔铁塔与河岸', '从铁塔周边散步到塞纳河，比较不同观看角度', '巴黎 · 第七区', '90–120 分钟', '可以选择仅在周边看铁塔，也可以再确认登塔门票。两种安排所需时间不同，登塔名额、安检和天气需单独核对。'],
    ['paris-louvre', '卢浮宫艺术半日', '选一两个主题展区，给艺术与建筑留足时间', '巴黎 · 第一区', '3–4 小时', '适合愿意把半天交给艺术的人。先根据兴趣决定重点，再确认当期展区开放、预约与入场安排，照片展示的是馆外金字塔。'],
  ] },
  { regions: ['中国', 'china', 'cn'], aliases: ['北京', 'beijing', 'peking'], stops: [
    ['beijing-temple-heaven', '天坛建筑与古树', '看礼制建筑的几何秩序，再沿园路慢慢走', '北京 · 东城区天坛', '2–3 小时', '适合喜欢建筑、历史与公园散步的人。公园和部分景点的门票、开放时间可能不同，先确认想参观的区域。'],
    ['beijing-forbidden-city', '故宫宫殿轴线', '从宫门、院落与屋脊中认识紫禁城的尺度', '北京 · 东城区故宫', '3–4 小时', '适合对宫殿建筑与历史感兴趣的人。提前核对预约、入场方向和展区安排，再按体力决定走主轴或增加专题展馆。'],
  ] },
  { regions: ['日本', 'japan', 'jp'], aliases: ['大阪', 'osaka'], stops: [
    ['osaka-castle', '大阪城公园与天守', '看护城河与城郭外观，按兴趣决定是否登楼', '大阪 · 中央区大阪城', '2–3 小时', '公园散步与天守展览可以分别选择。对历史展陈感兴趣再核对天守门票，单纯散步则按当天体力安排公园路线。'],
    ['osaka-dotonbori', '道顿堀运河街景', '沿运河看招牌与街区，把晚餐选择留在附近', '大阪 · 中央区道顿堀', '75–120 分钟', '适合喜欢热闹城市街景的人。具体餐厅另外匹配，热门路段可能拥挤，散步时间与用餐等待需要分别预留。'],
  ] },
  { regions: ['中国', 'china', 'cn'], aliases: ['杭州', 'hangzhou'], stops: [
    ['hangzhou-westlake', '西湖湖畔慢行', '挑一段堤岸看湖与远山，留一点不赶路的时间', '杭州 · 西湖', '90–150 分钟', '适合喜欢水景与轻步行的人。湖区范围较大，按住宿位置和体力选择一段，游船及岛屿参观的费用与安排单独确认。'],
    ['hangzhou-lingyin', '灵隐寺山林古刹', '在山林与殿宇之间放慢脚步，感受杭州的另一面', '杭州 · 西湖区灵隐', '2–3 小时', '适合喜欢宗教建筑与林间步行的人。景区与寺院的入场、预约和开放方式需按最新公告确认，参观时遵守现场指引。'],
  ] },
  { regions: ['美国', 'usa', 'us', 'oregon', '俄勒冈州'], aliases: ['波特兰', 'portland'], stops: [
    ['portland-japanese-garden', '波特兰日本庭园', '在石径、池水与植物之间，留一段慢看庭园的时间', '美国俄勒冈州波特兰 · 华盛顿公园', '90–120 分钟', '适合喜欢庭园设计与植物的人。不同季节有不同景色，门票、开放日及往返交通需确认，本卡指俄勒冈州波特兰。'],
    ['portland-pittock', '皮托克大厦与山城视野', '从历史住宅看波特兰的城市与山地关系', '美国俄勒冈州波特兰 · West Hills', '90–120 分钟', '适合喜欢历史住宅和城市景观的人。室内参观与周边观景可分别取舍，天气会影响远景，票务与开放情况待确认。'],
  ] },
  { regions: ['印度尼西亚', '印尼', 'indonesia', 'id'], aliases: ['巴厘岛', '峇厘岛', 'bali'], stops: [
    ['bali-tanah-lot', '海神庙海岸景观', '看海上岩石与寺庙轮廓，把时间留给潮汐和海风', '巴厘岛 · 塔巴南 Tanah Lot', '90–120 分钟', '适合喜欢海岸风景的人。潮汐、天气和宗教活动可能影响现场通行，具体可进入区域、交通与开放安排待确认。'],
    ['bali-uluwatu', '乌鲁瓦图悬崖寺庙', '在高处看印度洋海岸，体验悬崖与寺庙的组合', '巴厘岛 · 乌鲁瓦图', '90–120 分钟', '适合想看开阔海景的人。先确认服装要求、参观区域与交通，若想看表演需另外核对日期、门票和名额。'],
  ] },
];

export function cityHighlights(destination: string): ExploreCard[] {
  const [name, ...regions] = destination.toLowerCase().split(/[，,·]/).map((part) => part.trim());
  // Only use a local fallback if all supplied qualifiers belong to this place.
  const city = cities.find((entry) => entry.aliases.includes(name) &&
    regions.every((region) => entry.regions.includes(region)));
  return (city?.stops ?? []).map(([slug, title, subtitle, area, durationLabel, description]) => {
    const id = `city-${slug}`;
    return {
      id,
      category: 'sights',
      kind: 'place',
      title,
      subtitle,
      photo: cityPhotos[id] ? `/photos/cities/${id}.webp` : null,
      photoPosition: 'center',
      area,
      durationLabel,
      scheduleLabel: '开放日期、预约与入场安排待确认',
      priceLabel: '依出行日期与参观区域确认',
      sourceName: '地点介绍 · 实景图片来源见下方',
      verifiedAt: '出行信息待核实',
      availabilityNote: '景点发现选项，尚未确认出行日期的开放与名额',
      shortDesc: description,
      story: description,
    };
  });
}

// WebP derivatives are resized and re-encoded. Each retains the source license.
export const cityPhotos: Record<string, { author: string; source: string; license: string; licenseUrl: string }> = {
  "city-bali-tanah-lot": {
    "author": "Philip Nalangan",
    "source": "https://commons.wikimedia.org/wiki/File:Tanah_Lot_Bali_Indonesia_2.jpg",
    "license": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0"
  },
  "city-bali-uluwatu": {
    "author": "Jorge Franganillo",
    "source": "https://commons.wikimedia.org/wiki/File:Uluwatu_Temple_(49813856427).jpg",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0"
  },
  "city-beijing-forbidden-city": {
    "author": "Bjoertvedt",
    "source": "https://commons.wikimedia.org/wiki/File:Forbidden_City_IMG_4326_Supreme_Harmony_courtyard_east.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "city-beijing-temple-heaven": {
    "author": "Andrey Filippov 安德烈 from Moscow, Russia",
    "source": "https://commons.wikimedia.org/wiki/File:Temple_of_Heaven,_Beijing,_China_(37500120664).jpg",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0"
  },
  "city-hangzhou-lingyin": {
    "author": "Ddccxl",
    "source": "https://commons.wikimedia.org/wiki/File:Lingyin_temple%EF%BC%88%E7%81%B5%E9%9A%90%E5%AF%BA%EF%BC%89.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "city-hangzhou-westlake": {
    "author": "ChiralJon",
    "source": "https://commons.wikimedia.org/wiki/File:West_Lake,_Hangzhou,_China.jpg",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0"
  },
  "city-osaka-castle": {
    "author": "Joli Rumi",
    "source": "https://commons.wikimedia.org/wiki/File:Osaka_Castle,_Osaka,_Japan.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "city-osaka-dotonbori": {
    "author": "inunami",
    "source": "https://commons.wikimedia.org/wiki/File:Dotonbori_20221026161357.jpg",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0"
  },
  "city-paris-eiffel": {
    "author": "John Salatas",
    "source": "https://commons.wikimedia.org/wiki/File:Eiffel_tower_paris.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "city-paris-louvre": {
    "author": "Guilhem Vellut from Annecy, France",
    "source": "https://commons.wikimedia.org/wiki/File:Pyramid_%40_Louvre_%40_Paris_(23379830064).jpg",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0"
  },
  "city-portland-japanese-garden": {
    "author": "ShaiHuludKitty",
    "source": "https://commons.wikimedia.org/wiki/File:Portland_japanese_garden.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "city-portland-pittock": {
    "author": "User:Cacophony",
    "source": "https://commons.wikimedia.org/wiki/File:PittockMansion.jpg",
    "license": "CC BY-SA 2.5",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.5"
  },
  "city-shanghai-bund": {
    "author": "GillyBerlin",
    "source": "https://commons.wikimedia.org/wiki/File:The_Bund_in_Shanghai.jpg",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0"
  },
  "city-shanghai-yuyuan": {
    "author": "© Stefan Fussan",
    "source": "https://commons.wikimedia.org/wiki/File:Shanghai_-_Yu_Garden_-_0011.jpg",
    "license": "CC BY-SA 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0"
  },
  "city-tokyo-meiji": {
    "author": "pohjolanpoluilla",
    "source": "https://commons.wikimedia.org/wiki/File:Meiji_Jingu_(26823122829).jpg",
    "license": "CC BY-SA 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0"
  },
  "city-tokyo-sensoji": {
    "author": "Arian Zwegers from Brussels, Belgium",
    "source": "https://commons.wikimedia.org/wiki/File:Tokyo,_Senso-ji_Temple_(6172875654).jpg",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0"
  }
};
