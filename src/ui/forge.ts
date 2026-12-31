/* Custom Character Forge: mask / hair / armor / colors / weapon / aura / transformation /
 * 3 abilities with custom gesture mapping. Live-previews on the main stage. */
import type { CharacterDef, EffectKind, GestureZone, HandSign, TransformStyle } from '../engine/types';
import {
  CUSTOM_ABILITY_CATALOG,
  CUSTOM_ARMORS,
  CUSTOM_AURAS,
  CUSTOM_GESTURE_OPTIONS,
  CUSTOM_HAIRSTYLES,
  CUSTOM_MASKS,
  CUSTOM_WEAPONS,
  DEFAULT_CUSTOM_CHARACTER,
  buildCustomCharacter,
  type CustomAbilityInput,
  type CustomArmorId,
  type CustomAuraId,
  type CustomCharacterInput,
  type CustomHairId,
  type CustomMaskId,
  type CustomWeaponId,
} from '../engine/custom';
import { getCharacterHeadThumb } from '../engine/art';

export interface ForgeContext {
  getCustoms(): CharacterDef[];
  saveCustom(def: CharacterDef): Promise<void>;
  deleteCustom(id: string): Promise<void>;
  equip(def: CharacterDef, opts?: { transform?: boolean }): void;
  testTransform(def: CharacterDef): void;
  toast(message: string): void;
  onPreview(def: CharacterDef): void;
}

const TRANSFORM_STYLES: Array<{ value: TransformStyle; label: string }> = [
  { value: 'aura', label: 'Aura eruption' },
  { value: 'armor', label: 'Armor manifest' },
  { value: 'mask', label: 'Mask assembly' },
  { value: 'hair', label: 'Hair ignition' },
  { value: 'eyes', label: 'Eye awakening' },
  { value: 'cloak', label: 'Cloak / cape surge' },
  { value: 'hat', label: 'Hat conjure' },
  { value: 'lightning', label: 'Lightning strike' },
  { value: 'flame', label: 'Flame rebirth' },
  { value: 'void', label: 'Void rift' },
  { value: 'tech', label: 'Nanotech suit-up' },
];

const ZONES: Array<{ value: GestureZone; label: string }> = [
  { value: 'any', label: 'Anywhere' },
  { value: 'raised', label: 'Raised (above shoulder)' },
  { value: 'near_face', label: 'Near face' },
  { value: 'center', label: 'At chest / center' },
];

const EFFECT_GLYPHS: Record<string, string> = {
  orb: '◉', beam: '➤', lightning: 'ϟ', portal: '◎', shield: '⬡', domain: '✦', weapon: '⚔', speed: '»',
  web: '#', chaos: '∞', armor: '⛨', blast: '✸', eyes: '◉', summon: '♜', slash: '✧', dragon: '≋', awaken: '▲', clones: '⧉',
};

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function cloneDefault(): CustomCharacterInput {
  const d = DEFAULT_CUSTOM_CHARACTER;
  return {
    ...d,
    colors: { ...d.colors },
    transformation: { ...d.transformation },
    abilities: d.abilities.map((a) => ({ ...a })),
  };
}

/** Reverse a saved custom CharacterDef back into editable form input. */
export function defToCustomInput(def: CharacterDef): CustomCharacterInput {
  const parts = (def.art.head || '').split(':');
  const mask = (CUSTOM_MASKS.some((m) => m.id === parts[1]) ? parts[1] : 'visor') as CustomMaskId;
  const hair = (CUSTOM_HAIRSTYLES.some((h) => h.id === parts[2]) ? parts[2] : 'spiky') as CustomHairId;
  const hairColor = /^#[0-9a-fA-F]{6}$/.test(parts[3] ?? '') ? parts[3] : '#e2e8f0';
  const armor = (CUSTOM_ARMORS.some((a) => a.id === def.art.body) ? def.art.body : 'gojo') as CustomArmorId;
  const weapon = (CUSTOM_WEAPONS.some((w) => w.id === (def.art.weapon ?? 'none')) ? def.art.weapon ?? 'none' : 'none') as CustomWeaponId;
  const aura = (CUSTOM_AURAS.some((a) => a.id === def.art.aura) ? def.art.aura : 'cosmic') as CustomAuraId;
  const abilities: CustomAbilityInput[] = def.abilities.slice(0, 3).map((a) => ({
    name: a.name,
    effect: a.effect,
    gesture: a.gesture.sign,
    zone: a.gesture.zone ?? 'any',
    holdToCast: Boolean(a.holdToCast),
  }));
  return {
    id: def.id,
    name: def.name,
    title: def.title,
    colors: { primary: def.colors.primary, secondary: def.colors.secondary, glow: def.colors.glow },
    mask,
    hairStyle: hair,
    hairColor,
    armor,
    weapon,
    aura,
    transformation: {
      name: def.transformation.name,
      tagline: def.transformation.tagline,
      style: def.transformation.style,
    },
    abilities: abilities.length ? abilities : cloneDefault().abilities,
  };
}

interface AbilityControls {
  name: HTMLInputElement;
  effect: HTMLSelectElement;
  gesture: HTMLSelectElement;
  zone: HTMLSelectElement;
  hold: HTMLInputElement;
}

export class ForgeController {
  private panel: HTMLElement;
  private side: HTMLElement;
  private ctx: ForgeContext;
  private input: CustomCharacterInput = cloneDefault();
  private preview: CharacterDef | null = null;
  private previewTimer = 0;
  private formRoot: HTMLElement | null = null;
  private sideRoot: HTMLElement | null = null;

  constructor(panel: HTMLElement, side: HTMLElement, ctx: ForgeContext) {
    this.panel = panel;
    this.side = side;
    this.ctx = ctx;
  }

  getPreview(): CharacterDef | null {
    return this.preview;
  }

  /** Open the forge with an existing custom legend, or a fresh blank template. */
  open(def?: CharacterDef | null): void {
    if (def) {
      this.input = defToCustomInput(def);
    } else {
      this.input = cloneDefault();
      this.input.id = `custom-${Date.now().toString(36)}`;
    }
    // The forge always edits exactly three ability slots.
    const base = cloneDefault();
    while (this.input.abilities.length < 3) {
      const idx = this.input.abilities.length;
      this.input.abilities.push({ ...base.abilities[idx] });
    }
    this.buildForm();
    this.refreshPreview();
    this.renderSide();
  }

  refreshSaved(): void {
    this.renderSide();
    this.updateDeleteButton();
  }

  /* ───────────────────────────── Form construction ───────────────────────────── */

  private buildForm(): void {
    const root = el('div');
    const head = el('div', 'forge-head');
    head.append(el('div', 'eyebrow', 'CUSTOM CHARACTER FORGE'), el('h2', undefined, 'Forge a new legend'));
    head.append(
      el('p', undefined, 'Design the look, pick an aura and transformation, then bind three abilities to your own hand gestures. Changes preview live on the stage.'),
    );
    root.append(head);

    // Identity
    const sId = this.section('Identity');
    sId.append(
      this.field('Legend name', this.textInput(this.input.name, 28, (v) => { this.input.name = v; this.queuePreview(); })),
      this.field('Title / epithet', this.textInput(this.input.title, 48, (v) => { this.input.title = v; this.queuePreview(); })),
    );
    const swatchRow = el('div', 'forge-swatch-row');
    swatchRow.append(
      this.colorField('Primary', this.input.colors.primary, (v) => { this.input.colors.primary = v; this.queuePreview(); }),
      this.colorField('Secondary', this.input.colors.secondary, (v) => { this.input.colors.secondary = v; this.queuePreview(); }),
      this.colorField('Glow', this.input.colors.glow, (v) => { this.input.colors.glow = v; this.queuePreview(); }),
    );
    sId.append(swatchRow);
    root.append(sId);

    // Look
    const sLook = this.section('Look');
    const lookRow = el('div', 'field-row');
    lookRow.append(
      this.field('Mask', this.select(CUSTOM_MASKS.map((m) => ({ value: m.id, label: m.label })), this.input.mask, (v) => { this.input.mask = v as CustomMaskId; this.queuePreview(); })),
      this.field('Hair', this.select(CUSTOM_HAIRSTYLES.map((m) => ({ value: m.id, label: m.label })), this.input.hairStyle, (v) => { this.input.hairStyle = v as CustomHairId; this.queuePreview(); })),
    );
    sLook.append(lookRow);
    const colorRow = el('div', 'field-row');
    colorRow.append(
      this.field('Hair color', this.colorField('Hair', this.input.hairColor, (v) => { this.input.hairColor = v; this.queuePreview(); })),
      this.field('Aura', this.select(CUSTOM_AURAS.map((m) => ({ value: m.id, label: m.label })), this.input.aura, (v) => { this.input.aura = v as CustomAuraId; this.queuePreview(); })),
    );
    sLook.append(colorRow);
    const gearRow = el('div', 'field-row');
    gearRow.append(
      this.field('Armor / outfit', this.select(CUSTOM_ARMORS.map((m) => ({ value: m.id, label: m.label })), this.input.armor, (v) => { this.input.armor = v as CustomArmorId; this.queuePreview(); })),
      this.field('Weapon', this.select(CUSTOM_WEAPONS.map((m) => ({ value: m.id, label: m.label })), this.input.weapon, (v) => { this.input.weapon = v as CustomWeaponId; this.queuePreview(); })),
    );
    sLook.append(gearRow);
    root.append(sLook);

    // Transformation
    const sTf = this.section('Transformation');
    sTf.append(
      this.field('Transformation name', this.textInput(this.input.transformation.name, 32, (v) => { this.input.transformation.name = v; this.queuePreview(); })),
      this.field('Tagline', this.textInput(this.input.transformation.tagline, 90, (v) => { this.input.transformation.tagline = v; this.queuePreview(); })),
      this.field('Transformation style', this.select(TRANSFORM_STYLES, this.input.transformation.style, (v) => { this.input.transformation.style = v as TransformStyle; this.queuePreview(); })),
    );
    root.append(sTf);

    // Abilities
    const sAb = this.section('Abilities (3)');
    const note = el('div', 'note');
    note.style.marginBottom = '10px';
    note.innerHTML = 'Each ability gets its own <b>hand gesture</b>, <b>zone</b> and <b>hold-to-charge</b> behaviour. Pick a different gesture for each so they never collide.';
    sAb.append(note);
    for (let i = 0; i < 3; i++) {
      sAb.append(this.buildAbilityEditor(i));
    }
    root.append(sAb);

    // Actions
    const actions = el('div', 'forge-actions');
    const saveBtn = el('button', 'btn btn-accent', '✦ Save & Equip');
    saveBtn.addEventListener('click', () => void this.handleSave());
    const testBtn = el('button', 'btn', '▶ Test transformation');
    testBtn.addEventListener('click', () => {
      if (!this.preview) this.refreshPreview();
      if (this.preview) {
        this.ctx.equip(this.preview, { transform: false });
        this.ctx.testTransform(this.preview);
      }
    });
    const newBtn = el('button', 'btn', '＋ New');
    newBtn.addEventListener('click', () => this.open(null));
    const delBtn = el('button', 'btn btn-danger', 'Delete');
    delBtn.id = 'forge-delete';
    delBtn.addEventListener('click', () => void this.handleDelete());
    actions.append(saveBtn, testBtn, newBtn, delBtn);
    root.append(actions);

    this.panel.replaceChildren(root);
    this.formRoot = root;
    this.refreshPreview();
    this.updateDeleteButton();
  }

  private section(title: string): HTMLElement {
    const sec = el('div', 'forge-sec');
    sec.append(el('div', 'sec-title', title));
    return sec;
  }

  private field(label: string, control: HTMLElement): HTMLElement {
    const wrap = el('div', 'field');
    wrap.append(el('label', undefined, label), control);
    return wrap;
  }

  private textInput(value: string, maxLength: number, onInput: (v: string) => void): HTMLInputElement {
    const input = el('input');
    input.type = 'text';
    input.value = value;
    input.maxLength = maxLength;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.addEventListener('input', () => onInput(input.value));
    return input;
  }

  private select(options: Array<{ value: string; label: string }>, value: string, onChange: (v: string) => void): HTMLSelectElement {
    const sel = el('select');
    for (const o of options) sel.append(new Option(o.label, o.value));
    sel.value = value;
    sel.addEventListener('change', () => onChange(sel.value));
    return sel;
  }

  private colorField(label: string, value: string, onChange: (v: string) => void): HTMLElement {
    const wrap = el('div', 'color-field');
    const picker = el('input');
    picker.type = 'color';
    picker.value = value;
    picker.title = label;
    const tag = el('span', undefined, value);
    picker.addEventListener('input', () => {
      tag.textContent = picker.value;
      onChange(picker.value);
    });
    wrap.append(picker, tag);
    return wrap;
  }

  private buildAbilityEditor(i: number): HTMLElement {
    const ab = this.input.abilities[i] ?? cloneDefault().abilities[i];
    const box = el('div', 'ability-editor');
    const title = el('div', 'ability-editor-title');
    title.append(el('span', undefined, `ABILITY ${i + 1}`), el('em', undefined, 'slot ' + (i + 1)));
    box.append(title);

    const catalog = CUSTOM_ABILITY_CATALOG;
    const entry = catalog.find((c) => c.id === ab.effect) ?? catalog[0];

    const nameInput = this.textInput(ab.name, 28, (v) => { ab.name = v; this.queuePreview(); });
    const effectSel = this.select(catalog.map((c) => ({ value: c.id, label: `${EFFECT_GLYPHS[c.id] ?? '◆'}  ${c.label}` })), ab.effect, (v) => {
      ab.effect = v as EffectKind;
      const next = catalog.find((c) => c.id === v);
      if (next) {
        ab.gesture = next.defaultGesture;
        ab.zone = next.defaultZone;
        ab.holdToCast = next.defaultHold;
        gestureSel.value = next.defaultGesture;
        zoneSel.value = next.defaultZone;
        holdInput.checked = next.defaultHold;
      }
      this.queuePreview();
    });
    const gestureSel = this.select(CUSTOM_GESTURE_OPTIONS.map((g) => ({ value: g.sign, label: g.label })), ab.gesture, (v) => {
      ab.gesture = v as HandSign | 'automatic';
      this.queuePreview();
    });
    const zoneSel = this.select(ZONES, ab.zone, (v) => {
      ab.zone = v as GestureZone;
      this.queuePreview();
    });
    const holdInput = el('input');
    holdInput.type = 'checkbox';
    holdInput.className = 'switch';
    holdInput.checked = Boolean(ab.holdToCast ?? entry.defaultHold);
    holdInput.addEventListener('change', () => { ab.holdToCast = holdInput.checked; this.queuePreview(); });

    const row1 = el('div', 'field-row');
    row1.append(this.field('Ability name', nameInput), this.field('Effect', effectSel));
    const row2 = el('div', 'field-row');
    row2.append(this.field('Gesture', gestureSel), this.field('Zone', zoneSel));
    const holdLabel = el('label', 'toggle');
    const holdText = el('span');
    holdText.append(document.createTextNode('Hold to charge & release'));
    const holdSmall = el('small', undefined, 'Off = instant cast when the gesture is held briefly');
    holdText.append(holdSmall);
    holdLabel.append(holdText, holdInput);

    box.append(row1, row2, holdLabel);
    return box;
  }

  private updateDeleteButton(): void {
    const btn = this.panel.querySelector('#forge-delete') as HTMLButtonElement | null;
    if (!btn) return;
    const exists = this.ctx.getCustoms().some((c) => c.id === this.input.id);
    btn.style.display = exists ? '' : 'none';
  }

  /* ───────────────────────────── Preview / save / delete ───────────────────────────── */

  private queuePreview(): void {
    if (this.previewTimer) window.clearTimeout(this.previewTimer);
    this.previewTimer = window.setTimeout(() => {
      this.previewTimer = 0;
      this.refreshPreview();
    }, 45);
  }

  private refreshPreview(): void {
    // Trim to 3 ability slots (the form always edits 3).
    this.input.abilities = this.input.abilities.slice(0, 3);
    let def = buildCustomCharacter(this.input);
    // Keep the generated / existing id stable so saving updates the same legend.
    if (this.input.id && def.id !== this.input.id) {
      this.input.id = def.id;
      def = buildCustomCharacter(this.input);
    }
    this.preview = def;
    this.ctx.onPreview(def);
    this.renderSide();
  }

  private async handleSave(): Promise<void> {
    if (!this.preview) this.refreshPreview();
    const def = this.preview;
    if (!def) return;
    if (!def.name || def.name === 'Unnamed Legend') {
      this.ctx.toast('Give your legend a name before saving.');
      return;
    }
    await this.ctx.saveCustom(def);
    this.ctx.equip(def, { transform: true });
    this.ctx.toast(`Saved "${def.name}" to your multiverse.`);
    this.refreshSaved();
  }

  private async handleDelete(): Promise<void> {
    const id = this.input.id;
    if (!id) return;
    const existing = this.ctx.getCustoms().find((c) => c.id === id);
    if (!existing) return;
    await this.ctx.deleteCustom(id);
    this.ctx.toast(`Deleted "${existing.name}".`);
    this.open(null);
  }

  /* ───────────────────────────── Side panel ───────────────────────────── */

  private renderSide(): void {
    const root = el('div');
    this.sideRoot = root;

    const head = el('div', 'forge-head');
    head.append(el('div', 'eyebrow', 'YOUR MULTIVERSE'), el('h2', undefined, 'Saved legends'));
    root.append(head);

    const newBtn = el('button', 'btn btn-accent', '＋ Forge new legend');
    newBtn.style.width = '100%';
    newBtn.style.marginBottom = '12px';
    newBtn.addEventListener('click', () => this.open(null));
    root.append(newBtn);

    const list = el('div', 'forge-saved');
    const customs = this.ctx.getCustoms();
    if (!customs.length) {
      list.append(el('div', 'empty-note', 'No custom legends yet. Shape one on the left and hit "Save & Equip" — it will appear in your Custom universe and can be picked for Battle mode and Google Meet.'));
    }
    for (const c of customs) {
      const card = el('button', 'saved-card');
      if (c.id === this.input.id) card.classList.add('active');
      const thumb = el('div', 'saved-thumb');
      thumb.style.setProperty('--cc', c.colors.primary);
      const cv = el('canvas');
      cv.width = 92;
      cv.height = 92;
      const cx = cv.getContext('2d');
      if (cx) {
        const src = getCharacterHeadThumb(c);
        cx.drawImage(src, 0, 0, src.width, src.height, 0, 0, 92, 92);
      }
      thumb.append(cv);
      const meta = el('div');
      meta.style.minWidth = '0';
      meta.append(el('div', 'saved-name', c.name), el('div', 'saved-title', c.title));
      card.append(thumb, meta);
      card.addEventListener('click', () => this.open(c));
      list.append(card);
    }
    root.append(list);

    // Ability preview of current draft
    const abSec = el('div', 'sec');
    abSec.append(el('div', 'sec-title', 'Draft abilities'));
    const abList = el('div', 'ab-list');
    const preview = this.preview;
    if (preview) {
      for (const a of preview.abilities) {
        const row = el('div', 'ab-row');
        row.style.setProperty('--ab-color', a.color ?? preview.colors.glow);
        const icon = el('div', 'ab-row-icon', EFFECT_GLYPHS[a.effect] ?? '◆');
        const main = el('div', 'ab-row-main');
        const name = el('div', 'ab-row-name');
        name.append(document.createTextNode(a.name));
        const tag = el('span', 'tag', a.holdToCast ? 'HOLD' : 'INSTANT');
        tag.style.cssText = `font-family:var(--mono);font-size:8px;padding:1px 5px;border-radius:4px;background:rgba(255,255,255,.1);color:#cbd5f5;letter-spacing:.08em`;
        name.append(tag);
        const gest = el('div', 'ab-row-gesture', `✋ ${a.gesture.label}`);
        main.append(name, gest);
        row.append(icon, main);
        abList.append(row);
      }
    }
    abSec.append(abList);
    root.append(abSec);

    const tips = el('div', 'sec');
    tips.append(el('div', 'sec-title', 'Forge tips'));
    const tipList = el('div', 'forge-tip-list');
    const tipData: Array<[string, string]> = [
      ['Distinct gestures', 'Give each ability a different hand sign (and zone) so two abilities never fire from the same pose.'],
      ['Hold to charge', 'Hold abilities build power while you keep the gesture up, then fire when you drop it.'],
      ['Save & Equip', 'Saved legends join your Custom universe, Battle roster and the Google Meet picker.'],
    ];
    for (const [t, d] of tipData) {
      const div = el('div', 'forge-tip');
      div.append(el('b', undefined, t), document.createTextNode(d));
      tipList.append(div);
    }
    tips.append(tipList);
    root.append(tips);

    this.side.replaceChildren(root);
  }
}
