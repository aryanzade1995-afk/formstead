export type SitePreview = {
  hour: number
  weather: 'Clear'|'Summer'|'Rain'|'Winter'
  area: 'Urban'|'Rural'|'Coastal'|'Hillside'
}
export const defaultSite: SitePreview = { hour: 17, weather: 'Clear', area: 'Urban' }

// Art direction for the viewer only. Solar calculations use the project solar model.
export function siteLight({ hour, weather }: SitePreview) {
  const angle = Math.PI * (hour - 6) / 12
  const day = Math.max(0, Math.sin(angle))
  const haze = weather === 'Rain' ? .37 : weather === 'Winter' ? .72 : 1
  const cool = weather === 'Winter' || weather === 'Rain'
  const dusk = day < .45
  const warmth = Math.max(0,1-Math.abs(day-.25)/.25)
  const channel=(a:number,b:number)=>Math.round(a+(b-a)*warmth).toString(16).padStart(2,'0')
  return {
    dusk,
    rotation: .6 + (hour - 17) * Math.PI / 12,
    position: [34 * Math.cos(angle), 3 + day * (weather === 'Winter' ? 14 : 31), -18] as [number, number, number],
    sun: (.12 + day * (weather === 'Summer' ? 3.6 : 2.5)) * haze,
    color: day < .05 ? '#9eb4f6' : cool ? '#deedff' : '#ff'+channel(243,189)+channel(221,129),
    sky: (.055 + Math.sqrt(day) * 1.05) * haze,
    ambient: (.1 + day * .8) * Math.sqrt(haze),
    lamps: 20 + 180 * (1 - day * haze) ** 2,
    fog: day < .05 ? '#24324f' : cool ? '#bccbd4' : dusk ? '#d6c5ab' : '#c9dce8',
    range: weather === 'Rain' ? 72 : weather === 'Winter' ? 112 : 180,
  }
}
