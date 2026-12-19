import { Checkbox } from '../forms/Choice';
import { Field } from '../forms/Field';
import { Slider } from '../forms/Number';
import { Accordion } from '../layout/Accordion';
import { FilterPanel } from '../layout/FilterPanel';
import { Sheet } from '../overlays/Sheet';
import { Button } from '../primitives/Button';
import { Text } from '../primitives/Text';
import { plural, rupees } from './format';

export interface FilterValue {
  brands: string[];
  maxPrice: number;
  onOffer: boolean;
  inStock: boolean;
  vegOnly: boolean;
}

export interface ProductFiltersProps {
  value: FilterValue;
  onChange: (value: FilterValue) => void;
  brands: string[];
  /** Highest price in the list: the right end of the slider. */
  priceLimit: number;
  /** Products left after filtering. */
  resultCount: number;
  onClear: () => void;
  /** sidebar: next to the grid on desktop · sheet: slides up on phones. */
  layout?: 'sidebar' | 'sheet';
  open?: boolean;
  onClose?: () => void;
  /** Show the sheet in the page flow, for the component preview. */
  inline?: boolean;
}

/** Price, brand, offer, stock and veg filters. Changes apply straight away. */
export function ProductFilters({ value, onChange, brands, priceLimit, resultCount, onClear, layout = 'sidebar', open, onClose, inline }: ProductFiltersProps) {
  const set = (patch: Partial<FilterValue>) => onChange({ ...value, ...patch });
  const toggleBrand = (brand: string) =>
    set({ brands: value.brands.includes(brand) ? value.brands.filter((b) => b !== brand) : [...value.brands, brand] });
  const active = value.brands.length + Number(value.maxPrice < priceLimit) + Number(value.onOffer) + Number(value.inStock) + Number(value.vegOnly);

  const body = (
    <FilterPanel label="Filters" className="mn-filters">
      {layout === 'sidebar' && (
        <div className="mn-filters-head">
          <Text as="h2" variant="section-title">Filters</Text>
          {active > 0 && <Button variant="link" onClick={onClear}>Clear all</Button>}
        </div>
      )}
      <Accordion title="Price" defaultOpen>
        <Field label="Up to">
          <Slider min={0} max={priceLimit} step={10} value={value.maxPrice} format={rupees} onChange={(maxPrice) => set({ maxPrice })} />
        </Field>
      </Accordion>
      {brands.length > 0 && (
        <Accordion title="Brand" defaultOpen>
          {brands.map((b) => <Checkbox key={b} label={b} checked={value.brands.includes(b)} onChange={() => toggleBrand(b)} />)}
        </Accordion>
      )}
      <Accordion title="More" defaultOpen>
        <Checkbox label="On offer" checked={value.onOffer} onChange={(e) => set({ onOffer: e.target.checked })} />
        <Checkbox label="In stock" checked={value.inStock} onChange={(e) => set({ inStock: e.target.checked })} />
        <Checkbox label="Vegetarian only" checked={value.vegOnly} onChange={(e) => set({ vegOnly: e.target.checked })} />
      </Accordion>
    </FilterPanel>
  );

  if (layout === 'sidebar') return body;
  return (
    <Sheet open={open} onClose={onClose} inline={inline} label="Filters" title="Filters">
      {body}
      <div className="mn-filters-foot">
        <Button size="lg" onClick={onClear} disabled={active === 0}>Clear all</Button>
        <Button size="lg" variant="primary" onClick={onClose}>Show {plural(resultCount, 'product')}</Button>
      </div>
    </Sheet>
  );
}
