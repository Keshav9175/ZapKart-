// A frosted-glass panel. Everything that groups content on a page sits in one of these.
// "glass" is our own utility from index.css (see-through white + blur).
// padded={false} removes the inner padding, for lists whose rows have their own.
function Card({ as: Tag = "div", padded = true, className = "", children, ...rest }) {
  return (
    <Tag className={`glass rounded-3xl ${padded ? "p-5 sm:p-6" : ""} ${className}`} {...rest}>
      {children}
    </Tag>
  );
}

export default Card;
