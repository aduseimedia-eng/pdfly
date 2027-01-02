export default function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark" aria-hidden="true">
        <img src={`${import.meta.env.BASE_URL}pdfly-logo.png`} alt="" />
      </span>
      <span>pdfly</span>
    </div>
  );
}
