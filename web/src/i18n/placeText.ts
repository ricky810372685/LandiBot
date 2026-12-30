import { places } from './places.ts';

type Translate = (source: string, params?: Record<string, string>) => string;

// Recognize the labels created by discovery/places.ts, including cached cards.
// Names, opening hours, street addresses and source descriptions stay verbatim.
export function placeText(value: string, t: Translate): string | undefined {
  const distance = /^距中心约 ([\d.]+ k?m)$/.exec(value);
  if (distance) return t('距中心约 {distance}', { distance: distance[1] });

  const duration = /^建议 ([\d.–]+ (?:分钟|小时))$/.exec(value);
  if (duration) return t('建议 {duration}', { duration: t(duration[1]) });

  const hours = /^地图记录 (.+) · 出行前确认$/.exec(value);
  if (hours) return t('地图记录 {hours} · 出行前确认', { hours: hours[1] });

  const stars = /^地图标注 ([1-5]) 星$/.exec(value);
  if (stars) return t('地图标注 {n} 星', { n: stars[1] });

  if (value.includes(' · ')) {
    const parts = value.split(' · ');
    if (parts.some(part => Object.hasOwn(places, part))) {
      return parts.map(part => Object.hasOwn(places, part) || /^地图标注 [1-5] 星$/.test(part)
        ? t(part) : part).join(' · ');
    }
  }
  if (!value.includes('（直线距离）。')) return;
  const sentences = value.split('。');
  const result: string[] = [];
  for (const sentence of sentences) {
    if (!sentence) continue;
    const intro = /^(.+)的([^，]+)，(距中心约 [\d.]+ k?m)（直线距离）$/.exec(sentence);
    if (intro) {
      result.push(t('{city}的{type}，{distance}（直线距离）。', {
        city: t(intro[1]), type: t(intro[2]), distance: t(intro[3]),
      }));
    } else if (sentence.startsWith('当地名称为 ')) {
      result.push(t('当地名称为 {name}。', { name: sentence.slice(6) }));
    } else if (sentence.startsWith('地址为 ')) {
      result.push(t('地址为 {address}。', { address: sentence.slice(4) }));
    } else if (sentence.startsWith('菜系标注为 ')) {
      result.push(t('菜系标注为 {cuisine}。', { cuisine: sentence.slice(6) }));
    } else if (sentence.startsWith('建筑设计为 ')) {
      result.push(t('建筑设计为 {architect}。', { architect: sentence.slice(6) }));
    } else {
      const full = sentence + '。';
      result.push(Object.hasOwn(places, full) ? t(full) : full);
    }
  }
  return result.join(' ');
}
