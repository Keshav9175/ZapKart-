import { useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, ShoppingBasket, Trash2, Upload } from 'lucide-react';
import { Button, Checkbox, Field, IconBox, Input, MenuItem, Modal, plural, ProductImage, Tabs, useToast, type Category } from '@/zapkart';
import { ConfirmDialog } from '@admin/components/Dialogs';
import { ResourceTable } from '@admin/components/ResourceTable';
import { RowMenu } from '@admin/components/RowMenu';
import { Screen } from '@admin/components/Screen';
import { differs, useUnsavedPanel } from '@admin/components/Unsaved';
import { slug } from '@admin/data/storeForm';
import type { SubCategory } from '@admin/data/types';
import { useAdmin } from '@admin/state/AdminData';
import { useSession } from '@admin/state/Session';

type Form = { kind: 'category'; item?: Category } | { kind: 'sub'; item?: SubCategory; inside?: string };
type Removing = { kind: 'category'; item: Category } | { kind: 'sub'; item: SubCategory };

/** Categories and the sub-categories linked to them. */
export default function Categories() {
  const { categories, subCategories, products, moveCategory, deleteCategory, deleteSubCategory } = useAdmin();
  const { user } = useSession();
  const { toast } = useToast();
  const [tab, setTab] = useState('categories');
  const [form, setForm] = useState<Form | null>(null);
  const [remove, setRemove] = useState<Removing | null>(null);

  const listed = products.filter((p) => p.status !== 'archived');
  const inCategory = (c: Category) => listed.filter((p) => p.categoryId === c.id).length;
  const inSub = (s: SubCategory) => listed.filter((p) => p.subcategory === s.name && s.categoryIds.includes(p.categoryId)).length;
  const nameOf = (id: string) => categories.find((c) => c.id === id)?.name ?? id;
  const categoryOptions = categories.map((c) => ({ value: c.id, label: c.name }));
  const withProducts = [{ value: 'yes', label: 'With products' }, { value: 'no', label: 'Without products' }];

  // Nothing can be deleted while something else still points at it
  const uses = !remove ? [] : remove.kind === 'sub'
    ? [inSub(remove.item) && plural(inSub(remove.item), 'product')].filter(Boolean)
    : [remove.item.subcategories.length && `${remove.item.subcategories.length} sub-${remove.item.subcategories.length === 1 ? 'category' : 'categories'}`, inCategory(remove.item) && plural(inCategory(remove.item), 'product')].filter(Boolean);

  const isSub = tab === 'sub';
  const add = <Button variant="primary" icon={Plus} onClick={() => setForm({ kind: isSub ? 'sub' : 'category' })}>{isSub ? 'Add sub-category' : 'Add category'}</Button>;
  const cell = (item: { name: string; image: string }, look?: Category) => <span className="adm-product"><ProductImage src={item.image} alt="" tint={look?.tint ?? 'mint'} fallbackIcon={look?.icon ?? ShoppingBasket} /><span className="adm-product-text"><strong>{item.name}</strong></span></span>;

  return (
    <Screen title="Categories" needs="categories.edit">
      <div className="adm-tabs-row"><Tabs aria-label="Categories" value={tab} onChange={setTab} items={[{ value: 'categories', label: 'Categories', count: categories.length }, { value: 'sub', label: 'Sub-categories', count: subCategories.length }]} />{add}</div>
      {isSub ? (
        <ResourceTable
          key="sub" uses={[categories, products]} label="Sub-categories" noun="sub-categories" rows={subCategories} rowKey={(s) => s.id} onRowClick={(item) => setForm({ kind: 'sub', item })}
          search={{ placeholder: 'Search sub-categories', text: (s) => `${s.name} ${s.categoryIds.map(nameOf).join(' ')}` }}
          filters={[
            { id: 'category', label: 'Category', options: categoryOptions, test: (s, v) => s.categoryIds.includes(v) },
            { id: 'use', label: 'Products', options: withProducts, test: (s, v) => (inSub(s) > 0) === (v === 'yes') },
          ]}
          columns={[
            { key: 'name', header: 'Sub-category', sortable: true, render: (s) => cell(s, categories.find((c) => c.id === s.categoryIds[0])) },
            { key: 'categories', header: 'Category', width: '44%', hide: 'phone', sortable: true, sortValue: (s) => nameOf(s.categoryIds[0]), render: (s) => s.categoryIds.map(nameOf).join(' and ') },
            { key: 'products', header: 'Products', width: 112, numeric: true, className: 'adm-key', sortable: true, sortValue: inSub, render: inSub },
            {
              key: 'act', header: '', srHeader: 'Actions', width: 64, className: 'adm-col-more', render: (item) => (
                <RowMenu label={`Actions for ${item.name}`}>
                  <MenuItem icon={Pencil} onClick={() => setForm({ kind: 'sub', item })}>Edit</MenuItem>
                  <MenuItem icon={Trash2} danger onClick={() => setRemove({ kind: 'sub', item })}>Delete</MenuItem>
                </RowMenu>
              ),
            },
          ]}
          empty={{ art: 'empty-shelf', title: 'No sub-categories yet', text: 'Split a category into smaller groups, like Milk in Dairy.', actions: add }}
        />
      ) : (
        <ResourceTable
          key="categories" uses={[categories, products]} label="Categories" noun="categories" rows={categories} rowKey={(c) => c.id} onRowClick={(item) => setForm({ kind: 'category', item })}
          search={{ placeholder: 'Search categories', text: (c) => `${c.name} ${c.subcategories.join(' ')}` }}
          filters={[
            { id: 'category', label: 'Category', options: categoryOptions, test: (c, v) => c.id === v },
            { id: 'use', label: 'Products', options: withProducts, test: (c, v) => (inCategory(c) > 0) === (v === 'yes') },
          ]}
          columns={[
            { key: 'name', header: 'Category', sortable: true, render: (c) => cell(c, c) },
            { key: 'subs', header: 'Sub-categories', width: '44%', hide: 'phone', sortable: true, sortValue: (c) => c.subcategories.length, render: (c) => c.subcategories.join(', ') || 'None yet' },
            { key: 'products', header: 'Products', width: 112, numeric: true, className: 'adm-key', sortable: true, sortValue: inCategory, render: inCategory },
            {
              key: 'act', header: '', srHeader: 'Actions', width: 64, className: 'adm-col-more', render: (item) => {
                const at = categories.indexOf(item);
                return (
                  <RowMenu label={`Actions for ${item.name}`}>
                    <MenuItem icon={Pencil} onClick={() => setForm({ kind: 'category', item })}>Edit</MenuItem>
                    <MenuItem icon={Plus} onClick={() => setForm({ kind: 'sub', inside: item.id })}>Add sub-category</MenuItem>
                    <MenuItem icon={ArrowUp} disabled={at === 0} onClick={() => moveCategory(item.id, -1)}>Move up</MenuItem>
                    <MenuItem icon={ArrowDown} disabled={at === categories.length - 1} onClick={() => moveCategory(item.id, 1)}>Move down</MenuItem>
                    <MenuItem icon={Trash2} danger onClick={() => setRemove({ kind: 'category', item })}>Delete</MenuItem>
                  </RowMenu>
                );
              },
            },
          ]}
          empty={{ art: 'empty-shelf', title: 'No categories yet', text: 'Categories help shoppers find products.', actions: add }}
        />
      )}
      {form?.kind === 'category' && <CategoryForm category={form.item} onClose={() => setForm(null)} />}
      {form?.kind === 'sub' && <SubCategoryForm sub={form.item} inside={form.inside} onClose={() => setForm(null)} />}
      <Modal open={uses.length > 0} onClose={() => setRemove(null)} size="sm" icon={<IconBox icon={Trash2} size="lg" />} title={`${remove?.item.name} is still in use`} description={`Move or delete its ${uses.join(' and ')} first. Then you can delete it.`} footer={<Button onClick={() => setRemove(null)}>Close</Button>} />
      <ConfirmDialog
        open={!!remove && uses.length === 0} onClose={() => setRemove(null)} icon={Trash2} title={`Delete ${remove?.item.name}?`} confirm={remove?.kind === 'sub' ? 'Delete sub-category' : 'Delete category'} text="Nothing uses it. This can’t be undone."
        onConfirm={() => { if (remove) { (remove.kind === 'sub' ? deleteSubCategory : deleteCategory)(remove.item.id, user.name); toast({ title: `${remove.item.name} deleted` }); } }}
      />
    </Screen>
  );
}

/* ------------------------------------------------------------------- Forms */

function PhotoField({ image, onChange, look }: { image: string; onChange: (url: string) => void; look?: Category }) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="adm-my-photo adm-cat-photo">
      <ProductImage src={image} alt="" tint={look?.tint ?? 'mint'} fallbackIcon={look?.icon ?? ShoppingBasket} />
      <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onChange(URL.createObjectURL(f)); e.target.value = ''; }} />
      <Button icon={Upload} onClick={() => file.current?.click()}>{image ? 'Change photo' : 'Upload photo'}</Button>
    </div>
  );
}

function FormModal({ title, dirty, onClose, onSave, save, children }: { title: string; dirty: boolean; onClose: () => void; onSave: () => void; save: string; children: ReactNode }) {
  const { close, dialog } = useUnsavedPanel(dirty, onClose);
  return <><Modal open onClose={close} title={title} footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" onClick={onSave}>{save}</Button></>}>{children}</Modal>{dialog}</>;
}

function CategoryForm({ category, onClose }: { category?: Category; onClose: () => void }) {
  const { categories, saveCategory } = useAdmin();
  const { user } = useSession();
  const { toast } = useToast();
  const [name, setName] = useState(category?.name ?? '');
  const [image, setImage] = useState(category?.image ?? '');
  const [error, setError] = useState('');
  const save = () => {
    const clean = name.trim();
    if (!clean) return setError('Write a name.');
    if (categories.some((c) => c.id !== category?.id && c.name.toLowerCase() === clean.toLowerCase())) return setError('This category already exists.');
    saveCategory({ id: slug(clean), shortName: clean, icon: ShoppingBasket, tint: 'mint', subcategories: [], ...category, image, name: clean }, user.name);
    toast({ title: `${clean} saved` });
    onClose();
  };
  return (
    <FormModal title={category ? 'Edit category' : 'Add category'} save="Save category" dirty={name !== (category?.name ?? '') || image !== (category?.image ?? '')} onClose={onClose} onSave={save}>
      <PhotoField image={image} onChange={setImage} look={category} />
      <Field label="Name" required error={error}><Input value={name} onChange={(e) => { setName(e.target.value); setError(''); }} placeholder="Frozen food" /></Field>
    </FormModal>
  );
}

function SubCategoryForm({ sub, inside, onClose }: { sub?: SubCategory; inside?: string; onClose: () => void }) {
  const { categories, subCategories, products, saveSubCategory } = useAdmin();
  const { user } = useSession();
  const { toast } = useToast();
  const [d, setD] = useState<SubCategory>(() => sub ?? { id: '', name: '', image: '', categoryIds: inside ? [inside] : [] });
  const [start] = useState(d);
  const [errors, setErrors] = useState<{ name?: string; categories?: string }>({});
  const set = (p: Partial<SubCategory>) => { setD({ ...d, ...p }); setErrors({}); };
  const toggle = (c: Category, on: boolean) => {
    const used = on || !sub ? 0 : products.filter((p) => p.status !== 'archived' && p.subcategory === sub.name && p.categoryId === c.id).length;
    if (used) return setErrors({ categories: `${plural(used, 'product')} in ${c.name} still ${used === 1 ? 'uses' : 'use'} it.` });
    set({ categoryIds: on ? [...d.categoryIds, c.id] : d.categoryIds.filter((x) => x !== c.id) });
  };
  const save = () => {
    const name = d.name.trim();
    const e: typeof errors = {};
    if (!name) e.name = 'Write a name.';
    else if (subCategories.some((s) => s.id !== d.id && s.name.toLowerCase() === name.toLowerCase())) e.name = 'This sub-category already exists. Open it to link another category.';
    if (d.categoryIds.length === 0) e.categories = 'Choose at least one category.';
    setErrors(e);
    if (e.name || e.categories) return;
    saveSubCategory({ ...d, id: d.id || slug(name), name }, user.name);
    toast({ title: `${name} saved` });
    onClose();
  };
  return (
    <FormModal title={sub ? 'Edit sub-category' : 'Add sub-category'} save="Save sub-category" dirty={differs(d, start)} onClose={onClose} onSave={save}>
      <PhotoField image={d.image} onChange={(image) => set({ image })} look={categories.find((c) => c.id === d.categoryIds[0])} />
      <Field label="Name" required error={errors.name}><Input value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ice cream" /></Field>
      <Field label="Show it in" required group error={errors.categories}><div className="adm-checks adm-checks--two">{categories.map((c) => <Checkbox key={c.id} label={c.name} checked={d.categoryIds.includes(c.id)} onChange={(e) => toggle(c, e.target.checked)} />)}</div></Field>
    </FormModal>
  );
}
