export const DEFAULT_PAGE_PREFERENCES = {
    font: 'sans',
    smallText: false,
    fullWidth: false,
    locked: false,
    verified: false,
    verifiedAt: null,
    spellcheck: true,
};
export const COVER_PRESETS = [
    {
        id: 'matte-graphite',
        name: 'Graphite',
        kind: 'gradient',
        css: 'linear-gradient(135deg, #242424 0%, #313130 50%, #1F1F1F 100%)',
    },
    {
        id: 'warm-stone',
        name: 'Warm Stone',
        kind: 'gradient',
        css: 'linear-gradient(135deg, #3A3530 0%, #524B44 100%)',
    },
    {
        id: 'dusk-slate',
        name: 'Dusk Slate',
        kind: 'gradient',
        css: 'linear-gradient(135deg, #222B35 0%, #334150 100%)',
    },
    {
        id: 'muted-sage',
        name: 'Muted Sage',
        kind: 'gradient',
        css: 'linear-gradient(135deg, #26322B 0%, #3A4D41 100%)',
    },
    {
        id: 'terracotta-clay',
        name: 'Terracotta',
        kind: 'gradient',
        css: 'linear-gradient(135deg, #432B24 0%, #613E34 100%)',
    },
    {
        id: 'sand-linen',
        name: 'Sand Linen',
        kind: 'gradient',
        css: 'linear-gradient(135deg, #E8E3DA 0%, #D5CEC2 100%)',
    },
    {
        id: 'mist-fog',
        name: 'Mist Fog',
        kind: 'gradient',
        css: 'linear-gradient(135deg, #DFE5EA 0%, #C9D3DC 100%)',
    },
    {
        id: 'ochre-paper',
        name: 'Ochre Paper',
        kind: 'gradient',
        css: 'linear-gradient(135deg, #EFE5D0 0%, #DFCFAF 100%)',
    },
    {
        id: 'solid-charcoal',
        name: 'Charcoal',
        kind: 'solid',
        css: '#2B2B2B',
    },
    {
        id: 'solid-navy',
        name: 'Deep Ink',
        kind: 'solid',
        css: '#1F2D3D',
    },
    {
        id: 'solid-forest',
        name: 'Pine',
        kind: 'solid',
        css: '#233329',
    },
    {
        id: 'solid-ivory',
        name: 'Warm Ivory',
        kind: 'solid',
        css: '#F1EFEA',
    },
];
// Keep backwards compatibility export alias
export const COVER_GRADIENTS = COVER_PRESETS;
export function resolveCoverGradientCss(idOrCss) {
    const preset = COVER_PRESETS.find((g) => g.id === idOrCss);
    return preset ? preset.css : idOrCss;
}
