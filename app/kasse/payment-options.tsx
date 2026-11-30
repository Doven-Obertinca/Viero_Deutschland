export function PaymentOptions({
  methods,
  selected,
}: {
  methods: { id: string; name: string }[];
  selected?: string;
}) {
  return (
    <fieldset className="payment-options">
      <legend>Zahlungsart auswählen</legend>
      {methods.map((method) => (
        <label key={method.id}>
          <input
            type="radio"
            name="payment"
            value={method.id}
            defaultChecked={method.id === selected}
            required
          />
          <span>{method.name}</span>
        </label>
      ))}
      {!methods.length && (
        <p>Für diese Lieferung ist derzeit keine Zahlungsart verfügbar.</p>
      )}
    </fieldset>
  );
}
