import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router';
import { PenLine, Trash2 } from 'lucide-react';
import { ApiError } from '@/api/client';
import { deleteMyReview, getMyReview, getReviews, saveMyReview, spreadOf, toReview, type ApiReview, type MyReview, type ReviewTotals } from '@/api/reviews';
import { useAccount } from '@/state/account-context';
import { Alert, Button, ConfirmDialog, Field, Input, Modal, Rating, ReviewCard, ReviewSummary, SectionHeader, Skeleton, Textarea, useDiscard, useToast } from '@/zapkart';

const messageOf = (error: unknown) => (error instanceof ApiError ? error.message : 'Something went wrong. Try again.');

interface ProductReviewsProps {
  productId: string;
  productName: string;
  /** The average changed or was loaded: the product's title shows it too. */
  onTotals: (totals: ReviewTotals) => void;
}

/** "Ratings and reviews" on the product page. Buyers can write, change and delete their own. */
export function ProductReviews({ productId, productName, onTotals }: ProductReviewsProps) {
  const { account, logInFor } = useAccount();
  const { toast } = useToast();
  const { pathname } = useLocation();
  const [totals, setTotals] = useState<ReviewTotals>();
  const [reviews, setReviews] = useState<ApiReview[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [mine, setMine] = useState<MyReview>();
  const [writing, setWriting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const shopper = account?.user.email;

  const show = useCallback((t: ReviewTotals) => { setTotals(t); onTotals(t); }, [onTotals]);
  const load = useCallback(() => {
    let active = true; // the shopper may leave before the answer comes
    setFailed(false);
    getReviews(productId).then(
      (r) => { if (active) { show(r.summary); setReviews(r.reviews); setNext(r.next); } },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [productId, show]);
  useEffect(() => load(), [load]);
  useEffect(() => {
    let active = true;
    setMine(undefined);
    // If this fails there is simply no button: reading reviews still works
    if (shopper) getMyReview(productId).then((m) => { if (active) setMine(m); }, () => undefined);
    return () => { active = false; };
  }, [productId, shopper]);

  const more = () => {
    if (!next) return;
    setLoadingMore(true);
    getReviews(productId, next)
      .then((r) => { setReviews((prev) => [...prev, ...r.reviews.filter((n) => !prev.some((p) => p.id === n.id))]); setNext(r.next); })
      .catch((e: unknown) => toast({ title: 'More reviews didn’t load', text: messageOf(e) }))
      .finally(() => setLoadingMore(false));
  };
  const saved = (review: ApiReview, t: ReviewTotals) => {
    const isNew = !mine?.review;
    setMine({ canReview: true, review });
    setReviews((prev) => (prev.some((r) => r.id === review.id) ? prev.map((r) => (r.id === review.id ? review : r)) : isNew ? [review, ...prev] : prev));
    show(t);
    setWriting(false);
    toast({ title: isNew ? 'Thanks for your review' : 'Review changed' });
  };
  const remove = () => {
    const id = mine?.review?.id;
    deleteMyReview(productId).then(
      (t) => { setReviews((prev) => prev.filter((r) => r.id !== id)); setMine({ canReview: true, review: null }); show(t); toast({ title: 'Review deleted' }); },
      (e: unknown) => toast({ title: 'Your review wasn’t deleted', text: messageOf(e) }),
    );
  };

  const own = mine?.review;
  const action = !shopper ? <Button onClick={() => logInFor(pathname)}>Log in to review</Button>
    : own ? <span className="zk-review-own"><Button icon={PenLine} onClick={() => setWriting(true)}>Edit your review</Button><Button variant="ghost" icon={Trash2} onClick={() => setDeleting(true)}>Delete</Button></span>
    : mine?.canReview ? <Button icon={PenLine} onClick={() => setWriting(true)}>Write a review</Button>
    : mine ? <p>You can review this after it has been delivered to you.</p> : null;

  return (
    <section id="reviews" aria-labelledby="reviews-title" className="mn-pdp-reviews">
      <SectionHeader title="Ratings and reviews" headingId="reviews-title" />
      {failed ? (
        <div><Alert tone="warning" title="The reviews didn’t load" actions={<Button size="sm" onClick={load}>Try again</Button>} /></div>
      ) : (
        <div>
          <div className="zk-review-side">
            {!totals ? <Skeleton height={112} /> : totals.count > 0 ? <ReviewSummary rating={totals.rating} count={totals.count} spread={spreadOf(totals)} /> : <p>No reviews yet.</p>}
            {action}
          </div>
          <div>
            {!totals && <Skeleton height={112} />}
            {reviews.map((r) => <ReviewCard key={r.id} review={toReview(r, productId)} />)}
            {next && <Button className="zk-review-more" loading={loadingMore} onClick={more}>Show more reviews</Button>}
          </div>
        </div>
      )}
      <ReviewDialog open={writing} onClose={() => setWriting(false)} productId={productId} productName={productName} review={own ?? undefined} onSaved={saved} />
      <ConfirmDialog open={deleting} onClose={() => setDeleting(false)} icon={Trash2} title="Delete your review?" text="Your stars are taken off too." confirm="Delete" cancel="Keep it" onConfirm={remove} />
    </section>
  );
}

interface ReviewDialogProps {
  open: boolean;
  onClose: () => void;
  productId: string;
  productName: string;
  review?: ApiReview;
  onSaved: (review: ApiReview, totals: ReviewTotals) => void;
}

function ReviewDialog({ open, onClose, productId, productName, review, onSaved }: ReviewDialogProps) {
  const before = { rating: review?.rating ?? 0, title: review?.title ?? '', text: review?.text ?? '' };
  const [d, setD] = useState(before);
  const [wasOpen, setWasOpen] = useState(false);
  const [error, setError] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) { setD(before); setError(''); setProblem(''); setBusy(false); }
  }
  const dirty = open && (d.rating !== before.rating || d.title !== before.title || d.text !== before.text);
  const { tryClose, confirm } = useDiscard(dirty, onClose);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!d.rating) return setError('Choose 1 to 5 stars.');
    setBusy(true);
    setProblem('');
    saveMyReview(productId, d)
      .then((r) => onSaved(r.review, r.summary))
      .catch((x: unknown) => setProblem(messageOf(x)))
      .finally(() => setBusy(false));
  };
  return (
    <>
      <Modal open={open} onClose={tryClose} size="sm" title={review ? 'Edit your review' : 'Write a review'} description={productName}>
        <form className="mn-account-form" onSubmit={submit} noValidate>
          {problem && <Alert tone="danger" title={problem} />}
          <Field label="Your rating" required group error={error || undefined}><Rating value={d.rating} onChange={(rating) => { setD((p) => ({ ...p, rating })); setError(''); }} /></Field>
          <Field label="Title"><Input size="lg" value={d.title} maxLength={80} placeholder="Always fresh" onChange={(e) => setD((p) => ({ ...p, title: e.target.value }))} /></Field>
          <Field label="Your review" hint="Everyone can read it. We show only your first name and an initial."><Textarea rows={4} value={d.text} maxLength={1000} onChange={(e) => setD((p) => ({ ...p, text: e.target.value }))} /></Field>
          <Button type="submit" variant="primary" size="lg" block loading={busy}>{review ? 'Save' : 'Post review'}</Button>
        </form>
      </Modal>
      {confirm}
    </>
  );
}
