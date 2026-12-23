import { BACKDROPS, type Backdrop, type BackdropId } from "./backdrops";

export function BackdropPicker({
  chosen,
  onChoose,
}: {
  chosen: Backdrop;
  onChoose: (id: BackdropId) => void;
}) {
  return (
    <fieldset className="backdrops">
      <legend>Backdrop</legend>
      {BACKDROPS.map(({ id, name, edge, light }) => (
        <label key={id}>
          <input
            type="radio"
            name="backdrop"
            value={id}
            checked={id === chosen.id}
            onChange={() => onChoose(id)}
          />
          <span
            className={`swatch ${id}`}
            style={{
              backgroundImage: `radial-gradient(circle at 50% 40%, ${light}, ${edge})`,
            }}
          />
          {name}
        </label>
      ))}
    </fieldset>
  );
}
