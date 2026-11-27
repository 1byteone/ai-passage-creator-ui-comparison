import type { UiKit } from './types'

const preferenceKey = 'lingxi-brand-logos'

const names = {
  coss: {
    lingxi: ['折角羽笔', '方块羽笔', '星环', '叠层羽笔', '多面羽笔', '六边框羽笔', '立方组合', '斜切羽笔'],
    graphic: ['折面字母', '叠层方块', '圆弧字母', '空心立方', '斜角字母', '折纸字母', '双弧字母', '铅笔徽记'],
    primary: ['蓝色折面 C'],
  },
  align: {
    lingxi: ['锐角羽笔', '柔角羽笔', '书页羽笔', '圆角框羽笔', '折面羽笔', '圆形徽记', '叠框羽笔', '星形羽笔'],
    graphic: ['三角字母', '叠影字母', '书写方框', '定位准星', '折面双条', '短笔划', '钢笔徽记', '四角星'],
    primary: ['橙色折面 A'],
  },
  daisy: {
    lingxi: ['多彩花瓣', '勾边雏菊', '绿叶花簇', '圈线花朵', '枝叶羽笔', '水滴嫩芽', '盆栽羽笔', '青色花簇'],
    graphic: ['经典雏菊', '多色花瓣', '笑脸雏菊', '绿叶字母', '花与勾', '花朵杯', '双叶', '圆瓣小花'],
    primary: ['白瓣雏菊'],
  },
  heroui: {
    lingxi: ['折面羽笔', '淡紫羽笔', '双色羽笔', '六方徽记', '圆柱羽笔', '立方羽笔', '弧面羽笔', '圆形羽笔'],
    graphic: ['折带字母', '折面双翼', '六边立方', '方形徽记', '交织缎带', '圆角字母', '六边徽记', '扇面组合'],
    primary: ['紫色折带 H'],
  },
} satisfies Record<UiKit, Record<'lingxi' | 'graphic' | 'primary', string[]>>

export const brandLogoFamilies = [
  { id: 'lingxi', label: '灵犀标志' },
  { id: 'graphic', label: '图形标志' },
  { id: 'primary', label: '品牌主标' },
] as const

export type BrandLogo = { id: string; name: string; src: string; family: typeof brandLogoFamilies[number]['id'] }
export type BrandPreferences = Partial<Record<UiKit, string>>

export function brandLogoOptions(kit: UiKit): BrandLogo[] {
  return brandLogoFamilies.flatMap(({ id: family }) => names[kit][family].map((name, index) => {
    const number = String(index + 1).padStart(2, '0')
    const id = `${kit}-${family}-${number}`
    return { id, name, family, src: `${import.meta.env.BASE_URL}brand-logos/${id}.png` }
  }))
}

export function readBrandPreferences(): BrandPreferences {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(preferenceKey) ?? '{}')
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {}
    const values = stored as Record<string, unknown>
    const valid: BrandPreferences = {}
    for (const kit of Object.keys(names) as UiKit[]) {
      if (brandLogoOptions(kit).some(({ id }) => id === values[kit])) valid[kit] = values[kit] as string
    }
    return valid
  } catch {
    return {}
  }
}

export function saveBrandLogo(kit: UiKit, id: string): BrandPreferences {
  if (!brandLogoOptions(kit).some((item) => item.id === id)) throw new Error('请选择当前 UI 方案的标志。')
  const updated = { ...readBrandPreferences(), [kit]: id }
  localStorage.setItem(preferenceKey, JSON.stringify(updated))
  return updated
}
