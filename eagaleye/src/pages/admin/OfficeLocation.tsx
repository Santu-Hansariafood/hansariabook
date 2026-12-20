import { useEffect, useState, type FormEvent } from "react";
import { MapPin, LocateFixed } from "lucide-react";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import { InputField } from "../../components/ui/Field";
import Spinner from "../../components/ui/Spinner";
import { useToast } from "../../context/ToastContext";
import { officeLocationService } from "../../services/officeLocationService";
import { extractErrorMessage } from "../../utils/errorHandler";

const OFFICE_GEOFENCE_RADIUS_METERS = 500;

const OfficeLocation = () => {
  const { showToast } = useToast();
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let isCurrent = true;
    const loadLocation = async () => {
      try {
        const location = await officeLocationService.get();
        if (!isCurrent) return;
        if (location) {
          setLatitude(String(location.lat));
          setLongitude(String(location.lng));
          setUpdatedAt(location.updatedAt);
        }
      } catch (loadError) {
        if (isCurrent) setError(extractErrorMessage(loadError));
      } finally {
        if (isCurrent) setLoading(false);
      }
    };
    void loadLocation();
    return () => {
      isCurrent = false;
    };
  }, []);

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      setError("Location services are unavailable on this device.");
      return;
    }
    setLocating(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLatitude(String(coords.latitude));
        setLongitude(String(coords.longitude));
        setLocating(false);
      },
      (locationError) => {
        setError(
          locationError.code === locationError.PERMISSION_DENIED
            ? "Location permission was denied. Allow location access and try again."
            : "Unable to get your current location. Check device location services and try again.",
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    );
  };

  const saveLocation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (
      !Number.isFinite(lat) ||
      lat < -90 ||
      lat > 90 ||
      !Number.isFinite(lng) ||
      lng < -180 ||
      lng > 180
    ) {
      setError("Enter valid latitude and longitude coordinates.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const location = await officeLocationService.save({ lat, lng });
      setLatitude(String(location.lat));
      setLongitude(String(location.lng));
      setUpdatedAt(location.updatedAt);
      showToast("Office location saved.", "success");
    } catch (saveError) {
      setError(extractErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="rounded-2xl border border-primary-100 bg-gradient-to-br from-white to-secondary-50/60 p-5 dark:border-night-line dark:from-night-panel dark:to-night-raised sm:p-7">
        <p className="page-kicker">Workspace settings</p>
        <h1 className="page-title">Office location</h1>
        <p className="page-subtitle max-w-2xl">
          Set the office coordinates. Employee punch-in is allowed only within
          {` ${OFFICE_GEOFENCE_RADIUS_METERS} meters`} of this location.
        </p>
      </header>

      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex min-h-56 items-center justify-center">
          <Spinner size="lg" />
        </div>
      ) : (
        <Card className="space-y-5">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 text-primary-700 dark:bg-night-raised dark:text-ink-soft">
              <MapPin className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-heading text-xl font-semibold text-primary-900 dark:text-ink">
                Punch-in geofence
              </h2>
              <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                Save your office location using this device or enter its
                coordinates. Punch-out is not restricted by this setting.
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-primary-50 px-4 py-3 text-sm text-primary-700 dark:bg-night-raised dark:text-ink-soft">
            {updatedAt
              ? `Location active · Updated ${new Date(updatedAt).toLocaleDateString("en-IN")}`
              : "No office location is set. Employee punch-in is not geofenced until you save one."}
          </div>

          <form
            className="space-y-5"
            onSubmit={(event) => void saveLocation(event)}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <InputField
                id="office-latitude"
                label="Latitude"
                type="number"
                step="any"
                min="-90"
                max="90"
                required
                value={latitude}
                onChange={(event) => setLatitude(event.target.value)}
                placeholder="e.g. 22.5726"
              />
              <InputField
                id="office-longitude"
                label="Longitude"
                type="number"
                step="any"
                min="-180"
                max="180"
                required
                value={longitude}
                onChange={(event) => setLongitude(event.target.value)}
                placeholder="e.g. 88.3639"
              />
            </div>
            <div className="flex flex-col-reverse justify-between gap-3 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                onClick={useCurrentLocation}
                isLoading={locating}
              >
                <LocateFixed className="h-4 w-4" aria-hidden="true" />
                Use this device&apos;s location
              </Button>
              <Button type="submit" isLoading={saving}>
                Save office location
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
};

export default OfficeLocation;
