import { useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { Archive, IndianRupee, Pencil, Plus, RotateCcw, Trash2, Upload, X } from 'lucide-react';
import { Alert, Badge, Button, ButtonLink, Card, Dropzone, Field, Input, InputGroup, MenuItem, plural, ProductImage, rupees, Select, Tabs, TagInput, Textarea, useToast } from '@/zapkart';
import { ApiError } from '@/api/client';
import { useFailure } from '@admin/api/access';
import { createProduct, photoProblem, productBody, setProductStatus, updateProduct, uploadPhoto } from '@admin/api/catalog';
import { listStock, toInventory } from '@admin/api/stores';
import { ConfirmDialog } from '@admin/components/Dialogs';
import { RowMenu } from '@admin/components/RowMenu';
import { differs, useUnsavedPage } from '@admin/components/Unsaved';
import { ResourceTable } from '@admin/components/ResourceTable';
import { Screen } from '@admin/components/Screen';
import { NotFound } from '@admin/components/States';
import { ProductCell } from '@admin/components/Stock';
import { isRunning, productStatusInfo } from '@admin/data/rules';
import { slug } from '@admin/data/storeForm';
import type { CatalogPack, CatalogProduct } from '@admin/data/types';
import { useAdmin } from '@admin/state/AdminData';
import { useSession } from '@admin/state/Session';

const priceOf = (p: CatalogProduct) => { const all = p.packs.map((k) => k.price); const [a, b] = [Math.min(...all), Math.max(...all)]; return a === b ? rupees(a) : `${rupees(a)} to ${rupees(b)}`; };

export default function Products() {
  const { products, categories, inventory, stores } = useAdmin();
  const { can } = useSession();
  const { toast } = useToast();
  const go = useNavigate();
  const changeStatus = useStatusChange();
  const [tab, setTab] = useState<CatalogProduct['status']>(useLocation().state?.tab ?? 'live');
  const [archive, setArchive] = useState<{ ids: string[]; clear?: () => void } | null>(null);
  const named = (ids: string[]) => (ids.length === 1 ? products.find((p) => p.id === ids[0])?.name : plural(ids.length, 'product'));
  const bringBack = async (ids: string[]) => { if (await changeStatus(ids, 'draft')) toast({ title: `${named(ids)} moved to drafts` }); };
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
          ? <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => { void bringBack(ids).then(clear); }}>Bring back</Button>
          : <Button size="sm" variant="danger-ghost" icon={Archive} onClick={() => setArchive({ ids, clear })}>Archive</Button>) : undefined}
      />
      <ConfirmDialog
        open={!!archive} onClose={() => setArchive(null)} icon={Archive} title={`Archive ${named(archive?.ids ?? [])}?`} confirm="Archive" cancel={archive?.ids.length === 1 ? 'Keep it' : 'Keep them'} text={`Shoppers stop seeing ${archive?.ids.length === 1 ? 'it' : 'them'} in every store. You can bring ${archive?.ids.length === 1 ? 'it' : 'them'} back later.`}
        onConfirm={async () => {
          if (!archive) return;
          const { ids, clear } = archive;
          const was = tab;
          if (!(await changeStatus(ids, 'archived'))) return;
          clear?.();
          toast({ title: `${named(ids)} archived`, action: 'Undo', onAction: () => { void changeStatus(ids, was); } });
        }}
      />
    </Screen>
  );
}

/** Archive, bring back or put on sale through the API. True when it worked; a problem shows as a red toast. */
function useStatusChange() {
  const { subCategories, putProducts } = useAdmin();
  const { toast } = useToast();
  const failed = useFailure();
  return async (ids: string[], status: CatalogProduct['status']) => {
    try {
      putProducts(await setProductStatus(ids, status, subCategories));
      return true;
    } catch (error) {
      const message = failed(error);
      if (message) toast({ title: 'That didn’t work', text: message, tone: 'danger' });
      return false;
    }
  };
}

/** Server field names → this form's error keys ("packs.1.mrp" → "mrp1"). */
const fieldKey = (field: string) => {
  const pack = field.match(/^packs\.(\d+)\.(label|price|mrp)/);
  if (pack) return `${pack[2] === 'label' ? 'pack' : pack[2]}${pack[1]}`;
  return ({ subcategory: 'sub', image: 'photo' } as Record<string, string>)[field] ?? field;
};

/* ------------------------------------------------------------- Add and edit */

export function ProductEdit() {
  const { id } = useParams();
  const { products } = useAdmin();
  const { can } = useSession();
  const product = products.find((p) => p.id === id);
  const back = { to: '/products', label: 'Products' };
  if (id && !product) return <Screen title="Product not found" needs="products.view" back={back}><NotFound what="product" back="/products" backLabel="See all products" /></Screen>;
  return <ProductForm key={id ?? 'new'} product={product} readOnly={!can('products.edit')} />;
}

const blankPack = (): CatalogPack => ({ id: '', label: '', quantity: 1, unit: 'g', price: 0, mrp: 0, stock: 0 });

function ProductForm({ product, readOnly }: { product?: CatalogProduct; readOnly: boolean }) {
  const { products, categories, subCategories, stores, putProducts, replaceInventory } = useAdmin();
  const { can } = useSession();
  const { toast } = useToast();
  const go = useNavigate();
  const failed = useFailure();
  const changeStatus = useStatusChange();
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const busy = useRef(false); // one save at a time, even on a double click
  const photoInput = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<CatalogProduct>(() => product ?? { id: '', name: '', categoryId: '', subcategory: '', packs: [blankPack()], rating: 0, ratingCount: 0, description: '', highlights: [], facts: [], status: 'draft' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [archive, setArchive] = useState(false);
  const [askPrice, setAskPrice] = useState(false);
  const [start] = useState(draft);
  const { leave, dialog } = useUnsavedPage(!readOnly && differs(draft, start));
  // Only what customers already pay counts. A new size changes nothing for them
  const newPrices = product?.status === 'live' && product.packs.some((k) => { const now = draft.packs.find((x) => x.id === k.id); return !now || now.price !== k.price || now.mrp !== k.mrp; });
  const set = (patch: Partial<CatalogProduct>) => { setDraft((d) => ({ ...d, ...patch })); setErrors({}); };
  const setPack = (i: number, patch: Partial<CatalogPack>) => set({ packs: draft.packs.map((k, n) => (n === i ? { ...k, ...patch } : k)) });
  const category = categories.find((c) => c.id === draft.categoryId);

  const save = async (status: CatalogProduct['status'], sure = false) => {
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
    if (status === 'archived' || busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      // A draft may skip the category: it waits in the first one until someone finishes it
      const body = productBody({ ...draft, categoryId: draft.categoryId || categories[0].id }, status, subCategories);
      const saved = product ? await updateProduct(product.id, body, subCategories) : await createProduct(body, subCategories);
      putProducts([saved]);
      // New sizes got an empty shelf in every store: load the stock again so the Inventory page has them
      if (can('inventory.view')) {
        try { replaceInventory(toInventory(await listStock(), stores)); } catch { /* they show after a reload */ }
      }
      // Same status as before = a plain edit. Otherwise say where the product went.
      toast({ title: product?.status === status ? 'Changes saved' : status === 'live' ? `${saved.name} is on sale` : 'Saved as a draft', text: product ? undefined : 'Stores can add stock now.' });
      leave();
      go('/products', { state: { tab: status } });
    } catch (error) {
      const message = failed(error);
      if (error instanceof ApiError && error.field) {
        setErrors({ [fieldKey(error.field)]: message });
        toast({ title: 'Check the marked field', text: message, tone: 'danger' });
      } else if (message) {
        toast({ title: 'We couldn’t save the product', text: message, tone: 'danger' });
      }
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    const problem = photoProblem(file);
    if (problem) { setErrors({ photo: problem }); return; }
    setUploading(true);
    try {
      set({ image: await uploadPhoto('products', file) });
    } catch (error) {
      const message = failed(error);
      if (message) setErrors({ photo: message });
    } finally {
      setUploading(false);
    }
  };
  const info = productStatusInfo[draft.status];
  return (
    <Screen
      title={product?.name ?? 'Add product'} needs={product ? 'products.view' : 'products.edit'} badge={product && <Badge tone={info.tone}>{info.label}</Badge>} back={{ to: '/products', label: 'Products' }}
      actions={!readOnly && <>{draft.status !== 'live' && <Button disabled={saving || uploading} onClick={() => void save('draft')}>Save draft</Button>}<Button variant="primary" loading={saving} disabled={uploading} onClick={() => void save('live')}>{draft.status === 'live' ? 'Save changes' : 'Put on sale'}</Button></>}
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
            {draft.image ? (
              // A photo is there: show it, with small buttons on top to change or remove it
              <div className="adm-photo-frame">
                <ProductImage className="adm-photo" src={draft.image} alt={draft.name} tint={category?.tint ?? 'oat'} fallbackIcon={category?.icon ?? Archive} />
                {!readOnly && (
                  <div className="adm-photo-actions">
                    <Button size="sm" icon={Upload} loading={uploading} onClick={() => photoInput.current?.click()} aria-label="Change photo">Change</Button>
                    <Button size="sm" iconOnly icon={Trash2} aria-label="Remove photo" disabled={uploading} onClick={() => set({ image: undefined })} />
                  </div>
                )}
                <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { void pickPhoto(e.target.files?.[0]); e.target.value = ''; }} />
              </div>
            ) : readOnly ? (
              category && <ProductImage className="adm-photo" alt={draft.name} tint={category.tint} fallbackIcon={category.icon} />
            ) : (
              // No photo yet: only the drop area
              <Dropzone accept="image/jpeg,image/png,image/webp" multiple={false} disabled={uploading} title={uploading ? 'Uploading…' : 'Add a photo'} description="JPG, PNG or WebP. Square, plain background, up to 2 MB" onFiles={(f) => void pickPhoto(f[0])} />
            )}
            {errors.photo && <Alert className="adm-photo-problem" tone="danger" title="Photo not added" text={errors.photo} />}
          </Card>
          <Card as="section" title="Search words" titleAs="h2"><Field label="Other names shoppers use" hint="Press Enter after each word." error={errors.keywords}><TagInput value={draft.keywords ?? []} onChange={(keywords) => set({ keywords })} placeholder="doodh" disabled={readOnly} /></Field></Card>
          {product && product.status !== 'archived' && can('products.archive') && <Button variant="danger-ghost" icon={Archive} onClick={() => setArchive(true)}>Archive product</Button>}
        </div>
      </fieldset>
      <ConfirmDialog open={archive} onClose={() => setArchive(false)} icon={Archive} title={`Archive ${product?.name}?`} confirm="Archive product" text="Shoppers stop seeing it in every store. Past orders keep it, and you can bring it back later." onConfirm={async () => { if (!product || !(await changeStatus([product.id], 'archived'))) return; toast({ title: 'Product archived' }); leave(); go('/products', { state: { tab: 'archived' } }); }} />
      <ConfirmDialog open={askPrice} onClose={() => setAskPrice(false)} icon={IndianRupee} danger={false} title={`Change prices for ${draft.name}?`} confirm="Save changes" cancel="Go back" text="Shoppers in every store see the new prices and sizes right away." onConfirm={() => save('live', true)} />
      {dialog}
    </Screen>
  );
}
