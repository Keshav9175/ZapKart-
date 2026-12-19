import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { Pause, Pencil, Play, Plus, TicketPercent } from 'lucide-react';
import { Button, ButtonLink, Card, Checkbox, ChoiceCard, couponTitle, DescriptionList, Field, Input, InputGroup, RadioGroup, rupees, SegmentedControl, Stat, StatRow, Switch, Tabs, useToast } from '@/zapkart';
import { ConfirmDialog } from '@admin/components/Dialogs';
import { digits, LimitFields, MomentFields, OfferPreview, OfferStatusTag, useOfferActions } from '@admin/components/Offer';
import { PagedTable } from '@admin/components/PagedTable';
import { ResourceTable } from '@admin/components/ResourceTable';
import { Screen } from '@admin/components/Screen';
import { DetailSkeleton, LoadError, NotFound, type StateProps } from '@admin/components/States';
import { differs, useUnsavedPage } from '@admin/components/Unsaved';
import { ago, dayOf } from '@admin/data/clock';
import { blankOffer, offerDates, offerErrors, offerMoment, offerStatus, offerStatusInfo, usesText, type OfferErrors, type OfferUse } from '@admin/data/offers';
import { isRunning } from '@admin/data/rules';
import { shopperOf } from '@admin/data/seed';
import type { Offer, OfferStatus } from '@admin/data/types';
import { useAdmin, useNow } from '@admin/state/AdminData';
import { useOffers } from '@admin/state/offers';
import { useSession } from '@admin/state/Session';

const off = (list: OfferUse[]) => list.reduce((n, u) => n + u.off, 0);
const back = { to: '/offers', label: 'Offers' };

export default function Offers() {
  const { offers, usesOf, statusOf, uses } = useOffers();
  const { can } = useSession();
  const now = useNow();
  const go = useNavigate();
  const [tab, setTab] = useState<OfferStatus>(useLocation().state?.tab ?? 'live');
  const { menu, dialogs, may } = useOfferActions();
  const add = may && <ButtonLink as={Link} to="/offers/new" variant="primary" icon={Plus}>Add offer</ButtonLink>;
  const empties: Record<OfferStatus, StateProps> = {
    live: { art: 'coming-soon', title: 'No live offers', text: 'Shoppers can’t use any coupon right now.', actions: add },
    scheduled: { art: 'coming-soon', title: 'Nothing scheduled', text: 'Offers that start later wait here.' },
    paused: { art: 'all-done', title: 'No paused offers', text: 'Offers you pause wait here until you resume them.' },
    ended: { art: 'no-orders', title: 'No ended offers', text: 'Offers stay here after their last day, or when they are fully used.' },
  };
  return (
    <Screen title="Offers" needs="offers.view">
      <div className="adm-tabs-row"><Tabs aria-label="Offer status" value={tab} onChange={(v) => setTab(v as OfferStatus)} items={(Object.keys(offerStatusInfo) as OfferStatus[]).map((value) => ({ value, label: offerStatusInfo[value].label, count: offers.filter((o) => statusOf(o) === value).length }))} />{add}</div>
      <ResourceTable
        view={tab} uses={[offers, uses, can, now]} label="Offers" noun="offers" rows={offers.filter((o) => statusOf(o) === tab)} rowKey={(o) => o.id} onRowClick={(o) => go(`/offers/${o.id}`)} empty={empties[tab]}
        search={{ placeholder: 'Search by code or discount', text: (o) => `${o.code} ${couponTitle(o)}` }}
        columns={[
          { key: 'code', header: 'Code', width: '12%', strong: true, sortable: true, render: (o) => <Link to={`/offers/${o.id}`} onClick={(e) => e.stopPropagation()}>{o.code}</Link> },
          { key: 'off', header: 'Discount', width: '16%', className: 'adm-read', render: couponTitle },
          { key: 'min', header: 'Minimum order', width: '12%', numeric: true, hide: 'tablet', sortable: true, sortValue: (o) => o.minOrder, render: (o) => (o.minOrder ? rupees(o.minOrder) : 'None') },
          { key: 'dates', header: 'Dates', width: '20%', hide: 'phone', sortable: true, sortValue: (o) => o.endsAt, render: offerDates },
          { key: 'uses', header: 'Times used', numeric: true, hide: 'phone', sortable: true, sortValue: (o) => usesOf(o).length, render: (o) => usesText(o, usesOf(o).length) },
          { key: 'given', header: 'Discount given', numeric: true, className: 'adm-key', hide: 'phone', sortable: true, sortValue: (o) => off(usesOf(o)), render: (o) => rupees(off(usesOf(o))) },
          { key: 'status', header: 'Status', render: (o) => <OfferStatusTag offer={o} /> },
          ...(may ? [{ key: 'act', header: '', srHeader: 'Actions', width: 64, className: 'adm-col-more', render: (o: Offer) => menu(o) }] : []),
        ]}
      />
      {dialogs}
    </Screen>
  );
}

/* ----------------------------------------------------------------- Details */

export function OfferDetail() {
  const { id } = useParams();
  const { stores, categories, customers } = useAdmin();
  const { offers, usesOf, statusOf } = useOffers();
  const { can, screen } = useSession();
  const now = useNow();
  const go = useNavigate();
  const { menu, dialogs, edit, toggle, canEdit, running, may } = useOfferActions(() => go('/offers'));
  const offer = offers.find((o) => o.id === id);
  if (!offer || screen === 'empty') return <Screen title="Offer not found" needs="offers.view" back={back}><NotFound what="offer" back="/offers" backLabel="See all offers" /></Screen>;
  const list = usesOf(offer);
  const sales = list.reduce((n, u) => n + u.total, 0);
  const names = (ids: string[] | undefined, all: { id: string; name: string }[], none: string) => (ids?.length ? ids.map((x) => all.find((s) => s.id === x)?.name ?? x).join(', ') : none);
  return (
    <Screen
      title={offer.code} badge={<OfferStatusTag offer={offer} />} needs="offers.view" back={back} skeleton={<DetailSkeleton />}
      actions={may && <>{running(offer) && <Button icon={offer.paused ? Play : Pause} onClick={() => toggle(offer)}>{offer.paused ? 'Resume' : 'Pause'}</Button>}{canEdit(offer) && <Button icon={Pencil} onClick={() => edit(offer)}>Edit offer</Button>}{menu(offer, true)}</>}
    >
      <div className="adm-stack">
        <StatRow>
          <Stat label="Times used" value={list.length.toLocaleString('en-IN')} unit={offer.totalUses ? `of ${offer.totalUses.toLocaleString('en-IN')}` : undefined} />
          <Stat label="Discount given" value={rupees(off(list))} />
          <Stat label="Sales from these orders" value={rupees(sales)} />
          <Stat label="Average order" value={list.length ? rupees(Math.round(sales / list.length)) : '–'} />
        </StatRow>
        <div className="adm-two">
          <Card as="section" title="Orders that used it" titleAs="h2" flush>
            <PagedTable
              key={offer.id} caption={`Orders that used ${offer.code}`} rows={list} rowKey={(u) => u.orderId}
              empty={{ art: 'no-orders', title: 'No orders yet', text: statusOf(offer) === 'scheduled' ? `It starts on ${dayOf(offer.startsAt)}.` : 'Orders show up here once a shopper uses the code.' }}
              columns={[
                { key: 'id', header: 'Order', strong: true, render: (u) => (can('orders.view') ? <Link className="u-num" to={`/orders/${u.orderId}`}>{u.orderId}</Link> : <span className="u-num">{u.orderId}</span>) },
                ...(can('customers.view') ? [{ key: 'who', header: 'Shopper', className: 'adm-hide-phone', render: (u: OfferUse) => shopperOf(customers, u.customerId, u.storeId).name }] : []),
                { key: 'store', header: 'Store', className: 'adm-hide-phone', render: (u) => stores.find((s) => s.id === u.storeId)?.name },
                { key: 'at', header: 'Placed', className: 'adm-hide-tablet', render: (u) => <span className="u-muted">{ago(u.at, now)}</span> },
                { key: 'total', header: 'Order total', numeric: true, render: (u) => rupees(u.total) },
                { key: 'off', header: 'Discount', numeric: true, className: 'adm-key', render: (u) => rupees(u.off) },
              ]}
            />
          </Card>
          <Card as="section" title="Rules" titleAs="h2">
            <DescriptionList items={[
              { term: 'Discount', detail: couponTitle(offer) },
              { term: 'Minimum order', detail: offer.minOrder ? rupees(offer.minOrder) : 'None' },
              { term: 'Starts', detail: offerMoment(offer.startsAt) },
              { term: 'Ends', detail: offerMoment(offer.endsAt) },
              { term: 'Total uses', detail: offer.totalUses?.toLocaleString('en-IN') ?? 'No limit' },
              { term: 'Uses per shopper', detail: offer.perShopper ?? 'No limit' },
              { term: 'Shoppers', detail: offer.newOnly ? 'New shoppers only' : 'Everyone' },
              { term: 'Stores', detail: names(offer.storeIds, stores, 'All stores') },
              { term: 'Products', detail: names(offer.categoryIds, categories, 'All products') },
              { term: 'Coupon list', detail: offer.hidden ? 'Hidden, works when typed' : 'Shown in the cart' },
            ]} />
          </Card>
        </div>
      </div>
      {dialogs}
    </Screen>
  );
}

/* ------------------------------------------------------------ Add and edit */

export function OfferEdit() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const { offers, usesOf } = useOffers();
  const { screen } = useSession();
  const offer = offers.find((o) => o.id === id);
  const from = offers.find((o) => o.id === search.get('copy'));
  // An offer that was used is edited in the side panel of its own page
  if (id && (!offer || usesOf(offer).length > 0)) return <Screen title="Offer not found" needs="offers.edit" back={back}><NotFound what="offer" back="/offers" backLabel="See all offers" /></Screen>;
  if (screen === 'loading' || screen === 'error') return <Screen title={offer?.code ?? 'Add offer'} needs="offers.edit" back={back}>{screen === 'loading' ? <DetailSkeleton /> : <LoadError page />}</Screen>;
  return <OfferForm key={`${id}-${from?.id}`} offer={offer} from={from} />;
}

type Percent = { percent: number; upTo: number };
const kindOf = (o: Offer) => (o.off === 'delivery' ? 'delivery' : typeof o.off === 'number' ? 'amount' : 'percent');

function OfferForm({ offer, from }: { offer?: Offer; from?: Offer }) {
  const { offers, stores, categories, saveOffer } = useAdmin();
  const { user } = useSession();
  const { toast } = useToast();
  const now = useNow();
  const go = useNavigate();
  const [start] = useState<Offer>(() => offer ?? (from ? { ...from, id: '', code: '', startsAt: blankOffer().startsAt, endsAt: blankOffer().endsAt, paused: undefined } : blankOffer()));
  const [d, setD] = useState(start);
  const [errors, setErrors] = useState<OfferErrors>({});
  const [some, setSome] = useState({ stores: !!start.storeIds?.length, categories: !!start.categoryIds?.length });
  const [sure, setSure] = useState(false);
  const { leave, dialog } = useUnsavedPage(differs(d, start));
  const set = (patch: Partial<Offer>) => { setD((x) => ({ ...x, ...patch })); setErrors({}); };
  const pickKind = (k: string) => set({ off: k === 'delivery' ? 'delivery' : k === 'amount' ? (typeof start.off === 'number' ? start.off : 50) : typeof start.off === 'object' ? start.off : { percent: 10, upTo: 50 } });
  const percent = (patch: Partial<Percent>) => set({ off: { ...(d.off as Percent), ...patch } });
  const clean: Offer = { ...d, storeIds: some.stores ? d.storeIds : undefined, categoryIds: some.categories ? d.categoryIds : undefined };
  const live = !!offer && offerStatus(offer, 0, now) === 'live';

  const save = (confirmed = false) => {
    const e = offerErrors(clean, offers, 0, now, some);
    setErrors(e);
    if (Object.keys(e).length) { toast({ title: 'Some details are missing', text: 'Check the fields marked in red.', tone: 'danger' }); return; }
    if (live && !confirmed) { setSure(true); return; }
    saveOffer(clean, user.name);
    toast({ title: offer ? 'Offer saved' : `${d.code} is ready`, text: clean.startsAt > now ? `It starts on ${offerMoment(clean.startsAt)}.` : undefined });
    leave();
    go('/offers', { state: { tab: offerStatus(clean, 0, now) } });
  };
  const toggle = (key: 'storeIds' | 'categoryIds', id: string, on: boolean) => set({ [key]: on ? [...(d[key] ?? []), id] : (d[key] ?? []).filter((x) => x !== id) });
  const where = (key: 'storeIds' | 'categoryIds', part: 'stores' | 'categories', label: string, options: [string, string], list: { id: string; name: string }[]) => (
    <Field label={label} group error={errors[part]}>
      <SegmentedControl aria-label={label} value={some[part] ? 'some' : 'all'} onChange={(v) => { setSome({ ...some, [part]: v === 'some' }); setErrors({}); }} options={[{ value: 'all', label: options[0] }, { value: 'some', label: options[1] }]} />
      {some[part] && <div className="adm-checks adm-checks--two">{list.map((x) => <Checkbox key={x.id} label={x.name} checked={!!d[key]?.includes(x.id)} onChange={(e) => toggle(key, x.id, e.target.checked)} />)}</div>}
    </Field>
  );
  return (
    <Screen title={offer?.code ?? (from ? `Copy of ${from.code}` : 'Add offer')} needs="offers.edit" back={back} badge={offer && <OfferStatusTag offer={offer} />} actions={<Button variant="primary" onClick={() => save()}>{offer ? 'Save changes' : 'Save offer'}</Button>}>
      <div className="adm-form adm-two">
        <div className="adm-stack">
          <Card as="section" title="Discount" titleAs="h2">
            <div className="adm-stack">
              <RadioGroup className="adm-kinds" aria-label="Discount type" value={kindOf(d)} onChange={pickKind}>
                <ChoiceCard value="percent" title="Percent off" /><ChoiceCard value="amount" title="Fixed ₹ off" /><ChoiceCard value="delivery" title="Free delivery" />
              </RadioGroup>
              <div className="mn-form-grid">
                <Field label="Code" required error={errors.code}><Input value={d.code} maxLength={15} autoComplete="off" placeholder="FRESH10" onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} /></Field>
                <Field label="Minimum order" error={errors.minOrder}><InputGroup before="₹" inputMode="numeric" placeholder="No minimum" value={d.minOrder || ''} onChange={(e) => set({ minOrder: digits(e.target.value) })} /></Field>
                {typeof d.off === 'object' && (
                  <>
                    <Field label="Percent off" required error={errors.percent}><InputGroup after="%" inputMode="numeric" value={d.off.percent || ''} onChange={(e) => percent({ percent: digits(e.target.value) })} /></Field>
                    <Field label="Most it takes off" required error={errors.upTo}><InputGroup before="₹" inputMode="numeric" value={d.off.upTo || ''} onChange={(e) => percent({ upTo: digits(e.target.value) })} /></Field>
                  </>
                )}
                {typeof d.off === 'number' && <Field label="Amount off" required error={errors.amount}><InputGroup before="₹" inputMode="numeric" value={d.off || ''} onChange={(e) => set({ off: digits(e.target.value) })} /></Field>}
              </div>
            </div>
          </Card>
          <Card as="section" title="Dates" titleAs="h2">
            <div className="mn-form-grid">
              <MomentFields what="Starts" at={d.startsAt} error={errors.starts} onChange={(startsAt) => set({ startsAt })} />
              <MomentFields what="Ends" at={d.endsAt} error={errors.ends} onChange={(endsAt) => set({ endsAt })} />
            </div>
          </Card>
          <Card as="section" title="Limits" titleAs="h2"><div className="mn-form-grid"><LimitFields value={d} errors={errors} onChange={set} /></div></Card>
          <Card as="section" title="Where it works" titleAs="h2">
            <div className="adm-stack">
              {where('storeIds', 'stores', 'Stores', ['All stores', 'Chosen stores'], stores.filter((s) => isRunning(s) || d.storeIds?.includes(s.id)))}
              {where('categoryIds', 'categories', 'Products', ['All products', 'Chosen categories'], categories)}
            </div>
          </Card>
        </div>
        <Card as="section" title="In the website cart" titleAs="h2" className="adm-offer-side">
          <div className="adm-stack">
            <Switch label="Show in the coupon list" checked={!d.hidden} onChange={(e) => set({ hidden: e.target.checked ? undefined : true })} />
            <OfferPreview offer={clean} />
          </div>
        </Card>
      </div>
      <ConfirmDialog open={sure} onClose={() => setSure(false)} icon={TicketPercent} danger={false} title={`Change ${offer?.code}?`} confirm="Save changes" cancel="Go back" text="This offer is live, so shoppers see the change right away." onConfirm={() => save(true)} />
      {dialog}
    </Screen>
  );
}
