import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { Archive, IndianRupee, Pencil, Plus, RotateCcw, X } from 'lucide-react';
import { Alert, Badge, Button, ButtonLink, Card, Dropzone, Field, Input, InputGroup, MenuItem, plural, ProductImage, rupees, Select, Tabs, TagInput, Textarea, useToast, type Pack } from '@/zapkart';
import { ConfirmDialog } from '@admin/components/Dialogs';
import { RowMenu } from '@admin/components/RowMenu';
import { differs, useUnsavedPage } from '@admin/components/Unsaved';
import { ResourceTable } from '@admin/components/ResourceTable';
import { Screen } from '@admin/components/Screen';
import { DetailSkeleton, LoadError, NotFound } from '@admin/components/States';
import { ProductCell } from '@admin/components/Stock';
import { isRunning, productStatusInfo } from '@admin/data/rules';
import { slug } from '@admin/data/storeForm';
import type { CatalogProduct } from '@admin/data/types';
import { useAdmin } from '@admin/state/AdminData';
import { useSession } from '@admin/state/Session';

const priceOf = (p: CatalogProduct) => { const all = p.packs.map((k) => k.price); const [a, b] = [Math.min(...all), Math.max(...all)]; return a === b ? rupees(a) : `${rupees(a)} to ${rupees(b)}`; };

export default function Products() {
  const { products, categories, inventory, stores, setProductStatus } = useAdmin();
  const { can, user } = useSession();
  const { toast } = useToast();
  const go = useNavigate();
  const [tab, setTab] = useState<CatalogProduct['status']>(useLocation().state?.tab ?? 'live');
  const [archive, setArchive] = useState<{ ids: string[]; clear?: () => void } | null>(null);
  const named = (ids: string[]) => (ids.length === 1 ? products.find((p) => p.id === ids[0])?.name : plural(ids.length, 'product'));
  const bringBack = (ids: string[]) => { setProductStatus(ids, 'draft', user.name); toast({ title: `${named(ids)} moved to drafts` }); };
  const selling = stores.filter(isRunning);
  const inStores = (p: CatalogProduct) => selling.filter((s) => p.packs.some((k) => inventory[s.id]?.[`${p.id}/${k.id}`]?.stock)).length;
  const add = <ButtonLink as={Link} to="/products/new" variant="primary" icon={Plus}>Add product</ButtonLink>;
  return (
    <Screen title="Products" needs="products.view">
      <div className="adm-tabs-row"><Tabs aria-label="Product status" value={tab} onChange={(v) => setTab(v as typeof tab)} items={(['live', 'draft', 'archived'] as const).map((value) => ({ value, label: { live: 'On sale', draft: 'Drafts', archived: 'Archived' }[value], count: products.filter((p) => p.status === value).length }))} />{can('products.edit') && add}</div>
      <ResourceTable
        view={tab} uses={[categories, inventory, stores, can]} label="Products" noun="products" rows={products.filter((p) => p.status === tab)} rowKey={(p) => p.id} onRowClick={(p) => go(`/products/${p.id}`)}
        search={{ placeholder: 'Search by name or brand', text: (p) => `${p.name} ${p.brand ?? ''} ${p.keywords?.join(' ') ?? ''}` }}
        filters={[
          { id: 'category', label: 'Category', options: categories.map((c) => ({ value: c.id, label: c.name })), test: (p, v) => p.categoryId === v },
          { id: 'photo', label: 'Photo', options: [{ value: 'no', label: 'Without a photo' }, { value: 'yes', label: 'With a photo' }], test: (p, v) => !!p.image === (v === 'yes') },
        ]}
        columns={[
          { key: 'name', header: 'Product', width: '32%', sortable: true, render: (p) => <ProductCell product={p} meta={p.brand ?? p.subcategory} /> },
          { key: 'category', header: 'Category', hide: 'tablet', sortable: true, sortValue: (p) => p.categoryId, render: (p) => categories.find((c) => c.id === p.categoryId)?.name },
          { key: 'packs', header: 'Sizes', numeric: true, hide: 'phone', render: (p) => p.packs.length },
          { key: 'price', header: 'Price', numeric: true, className: 'adm-key', sortable: true, sortValue: (p) => p.packs[0].price, render: priceOf },
          { key: 'stores', header: 'In stock at', hide: 'phone', sortable: true, sortValue: inStores, render: (p) => { const n = inStores(p); return <span className={n === 0 ? 'adm-bad' : 'u-muted'}>{n} of {plural(selling.length, 'store')}</span>; } },
          ...(can('products.edit') ? [{
            key: 'act', header: '', srHeader: 'Actions', width: 64, className: 'adm-col-more', render: (p: CatalogProduct) => (
              <RowMenu label={`Actions for ${p.name}`}>
                <MenuItem icon={Pencil} onClick={() => go(`/products/${p.id}`)}>Edit</MenuItem>
                {can('products.archive') && (p.status === 'archived'
                  ? <MenuItem icon={RotateCcw} onClick={() => bringBack([p.id])}>Bring back</MenuItem>
                  : <MenuItem icon={Archive} danger onClick={() => setArchive({ ids: [p.id] })}>Archive</MenuItem>)}
              </RowMenu>
            ),
          }] : []),
        ]}
        empty={tab === 'live' ? { art: 'coming-soon', title: 'No products yet', text: 'Add your first product. Stores can stock it right after.', actions: can('products.edit') && add } : { art: 'empty-shelf', title: tab === 'draft' ? 'No drafts' : 'Nothing archived', text: tab === 'draft' ? 'Products you save without publishing wait here.' : 'Archived products can be brought back from here.' }}
        bulkActions={can('products.archive') ? (ids, clear) => (tab === 'archived'
          ? <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => { bringBack(ids); clear(); }}>Bring back</Button>
          : <Button size="sm" variant="danger-ghost" icon={Archive} onClick={() => setArchive({ ids, clear })}>Archive</Button>) : undefined}
      />
      <ConfirmDialog
        open={!!archive} onClose={() => setArchive(null)} icon={Archive} title={`Archive ${named(archive?.ids ?? [])}?`} confirm="Archive" cancel={archive?.ids.length === 1 ? 'Keep it' : 'Keep them'} text={`Shoppers stop seeing ${archive?.ids.length === 1 ? 'it' : 'them'} in every store. You can bring ${archive?.ids.length === 1 ? 'it' : 'them'} back later.`}
        onConfirm={() => { if (!archive) return; setProductStatus(archive.ids, 'archived', user.name); archive.clear?.(); toast({ title: `${named(archive.ids)} archived`, action: 'Undo', onAction: () => setProductStatus(archive.ids, tab, user.name) }); }}
      />
    </Screen>
  );
}

/* ------------------------------------------------------------- Add and edit */

export function ProductEdit() {
  const { id } = useParams();
  const { products } = useAdmin();
  const { can, screen } = useSession();
  const product = products.find((p) => p.id === id);
  const back = { to: '/products', label: 'Products' };
  if (id && !product) return <Screen title="Product not found" needs="products.view" back={back}><NotFound what="product" back="/products" backLabel="See all products" /></Screen>;
  if (screen === 'loading' || screen === 'error') return <Screen title={product?.name ?? 'Add product'} needs="products.view" back={back}>{screen === 'loading' ? <DetailSkeleton /> : <LoadError page />}</Screen>;
  return <ProductForm key={id ?? 'new'} product={product} readOnly={!can('products.edit')} />;
}

const blankPack = (): Pack => ({ id: '', label: '', quantity: 1, unit: 'g', price: 0, mrp: 0, stock: 0 });

function ProductForm({ product, readOnly }: { product?: CatalogProduct; readOnly: boolean }) {
  const { products, categories, saveProduct, setProductStatus } = useAdmin();
  const { user, can } = useSession();
  const { toast } = useToast();
  const go = useNavigate();
  const [draft, setDraft] = useState<CatalogProduct>(() => product ?? { id: '', name: '', categoryId: '', subcategory: '', packs: [blankPack()], rating: 0, ratingCount: 0, description: '', highlights: [], facts: [], status: 'draft' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [archive, setArchive] = useState(false);
  const [askPrice, setAskPrice] = useState(false);
  const [start] = useState(draft);
  const { leave, dialog } = useUnsavedPage(!readOnly && differs(draft, start));
  // Only what customers already pay counts. A new size changes nothing for them
  const newPrices = product?.status === 'live' && product.packs.some((k) => { const now = draft.packs.find((x) => x.id === k.id); return !now || now.price !== k.price || now.mrp !== k.mrp; });
  const set = (patch: Partial<CatalogProduct>) => { setDraft((d) => ({ ...d, ...patch })); setErrors({}); };
  const setPack = (i: number, patch: Partial<Pack>) => set({ packs: draft.packs.map((k, n) => (n === i ? { ...k, ...patch } : k)) });
  const category = categories.find((c) => c.id === draft.categoryId);

  const save = (status: CatalogProduct['status'], sure = false) => {
    const e: Record<string, string> = {};
    if (!draft.name.trim()) e.name = 'Write the product name.';
    else if (!product && products.some((p) => p.id === slug(draft.name) || p.name.toLowerCase() === draft.name.trim().toLowerCase())) e.name = 'A product with this name already exists.';
    if (status === 'live') {
      if (!draft.categoryId) e.category = 'Choose a category.';
      else if (!draft.subcategory) e.sub = 'Choose a sub-category.';
    }
    draft.packs.forEach((k, i) => {
      if (!k.label.trim()) e[`pack${i}`] = 'Write a size, like 500 g.';
      else if (!(k.price > 0)) e[`price${i}`] = 'Add a price.';
      else if (k.mrp < k.price) e[`mrp${i}`] = 'MRP can’t be lower than the price.';
    });
    setErrors(e);
    if (Object.keys(e).length) { toast({ title: 'Some details are missing', text: 'Check the fields marked in red.', tone: 'danger' }); return; }
    if (newPrices && !sure) { setAskPrice(true); return; }
    const id = product?.id ?? slug(draft.name);
    saveProduct({ ...draft, id, status, categoryId: draft.categoryId || categories[0].id, subcategory: draft.subcategory || categories[0].subcategories[0], packs: draft.packs.map((k) => ({ ...k, id: k.id || slug(k.label) })) }, user.name);
    toast({ title: status === 'live' ? `${draft.name} is on sale` : 'Saved as a draft', text: product ? undefined : 'Stores can add stock now.' });
    leave();
    go('/products', { state: { tab: status } });
  };
  const info = productStatusInfo[draft.status];
  return (
    <Screen
      title={product?.name ?? 'Add product'} needs={product ? 'products.view' : 'products.edit'} badge={product && <Badge tone={info.tone}>{info.label}</Badge>} back={{ to: '/products', label: 'Products' }}
      actions={!readOnly && <>{draft.status !== 'live' && <Button onClick={() => save('draft')}>Save draft</Button>}<Button variant="primary" onClick={() => save('live')}>{draft.status === 'live' ? 'Save changes' : 'Put on sale'}</Button></>}
    >
      <fieldset disabled={readOnly} className="adm-form adm-two">
        <div className="adm-stack">
          {readOnly && <Alert tone="neutral" title="You can look, but not change" text="Ask a catalog manager if something here is wrong." />}
          <Card as="section" title="Details" titleAs="h2">
            <div className="mn-form-grid">
              <Field label="Name" required error={errors.name} full><Input value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="Brown bread" /></Field>
              <Field label="Brand"><Input value={draft.brand ?? ''} onChange={(e) => set({ brand: e.target.value })} placeholder="Leave empty for loose items" /></Field>
              <Field label="Food type"><Select value={draft.diet ?? ''} onChange={(v) => set({ diet: (v || undefined) as CatalogProduct['diet'] })} options={[{ value: '', label: 'Not food' }, { value: 'veg', label: 'Veg' }, { value: 'non-veg', label: 'Non-veg' }]} /></Field>
              <Field label="Category" required error={errors.category}><Select placeholder="Choose" value={draft.categoryId} onChange={(categoryId) => set({ categoryId, subcategory: '' })} options={categories.map((c) => ({ value: c.id, label: c.name }))} /></Field>
              <Field label="Sub-category" required error={errors.sub}><Select placeholder={category ? 'Choose' : 'Choose a category first'} disabled={!category} value={draft.subcategory} onChange={(subcategory) => set({ subcategory })} options={category?.subcategories ?? []} /></Field>
              <Field label="Description" full><Textarea rows={3} maxLength={240} value={draft.description} onChange={(e) => set({ description: e.target.value })} /></Field>
            </div>
          </Card>
          <Card as="section" title="Sizes and prices" titleAs="h2" actions={!readOnly && <Button size="sm" icon={Plus} onClick={() => set({ packs: [...draft.packs, blankPack()] })}>Add size</Button>}>
            <div className="adm-packs">
              {draft.packs.map((k, i) => (
                <div key={i} className="adm-pack">
                  <Field label="Size" error={errors[`pack${i}`]}><Input value={k.label} placeholder="500 g" onChange={(e) => setPack(i, { label: e.target.value })} /></Field>
                  <Field label="Price" error={errors[`price${i}`]}><InputGroup before="₹" inputMode="numeric" value={k.price || ''} onChange={(e) => setPack(i, { price: Number(e.target.value.replace(/\D/g, '')) })} /></Field>
                  <Field label="MRP" error={errors[`mrp${i}`]}><InputGroup before="₹" inputMode="numeric" value={k.mrp || ''} onChange={(e) => setPack(i, { mrp: Number(e.target.value.replace(/\D/g, '')) })} /></Field>
                  {draft.packs.length > 1 && !readOnly && <Button variant="ghost" iconOnly icon={X} aria-label={`Remove size ${k.label || i + 1}`} onClick={() => set({ packs: draft.packs.filter((_, n) => n !== i) })} />}
                </div>
              ))}
            </div>
          </Card>
        </div>
        <div className="adm-stack">
          <Card as="section" title="Photo" titleAs="h2">
            {draft.image || category ? <ProductImage className="adm-photo" src={draft.image} alt={draft.name} tint={category?.tint ?? 'oat'} fallbackIcon={category?.icon ?? Archive} /> : null}
            {!readOnly && <Dropzone accept="image/*" multiple={false} title={draft.image ? 'Change photo' : 'Add a photo'} description="Square, plain background, up to 2 MB" onFiles={(f) => { if (f[0]) set({ image: URL.createObjectURL(f[0]) }); }} />}
          </Card>
          <Card as="section" title="Search words" titleAs="h2"><Field label="Other names shoppers use" hint="Press Enter after each word."><TagInput value={draft.keywords ?? []} onChange={(keywords) => set({ keywords })} placeholder="doodh" disabled={readOnly} /></Field></Card>
          {product && product.status !== 'archived' && can('products.archive') && <Button variant="danger-ghost" icon={Archive} onClick={() => setArchive(true)}>Archive product</Button>}
        </div>
      </fieldset>
      <ConfirmDialog open={archive} onClose={() => setArchive(false)} icon={Archive} title={`Archive ${product?.name}?`} confirm="Archive product" text="Shoppers stop seeing it in every store. Past orders keep it, and you can bring it back later." onConfirm={() => { if (product) setProductStatus([product.id], 'archived', user.name); toast({ title: 'Product archived' }); leave(); go('/products'); }} />
      <ConfirmDialog open={askPrice} onClose={() => setAskPrice(false)} icon={IndianRupee} danger={false} title={`Change prices for ${draft.name}?`} confirm="Save changes" cancel="Go back" text="Shoppers in every store see the new prices and sizes right away." onConfirm={() => save('live', true)} />
      {dialog}
    </Screen>
  );
}
