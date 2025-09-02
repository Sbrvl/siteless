"use client";

import { ArrowLeft, Bookmark, Ellipsis, MapPinned, UserMinus, UserPlus } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { ListPicker } from "@/components/lists/list-picker";
import { ActivityTab } from "@/components/place/activity-tab";
import { PipelineSection } from "@/components/place/pipeline-section";
import { PitchTab } from "@/components/place/pitch-tab";
import { PlaceOverview } from "@/components/place/place-overview";
import { categoryLabel } from "@/components/results/category";
import { Button, buttonClasses } from "@/components/ui/button";
import { CircleAction } from "@/components/ui/circle-action";
import { cx, focusRing } from "@/components/ui/class-names";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { IconButton } from "@/components/ui/icon-button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { PresenceLabel } from "@/components/ui/presence-label";
import { Skeleton } from "@/components/ui/skeleton";
import { Stars } from "@/components/ui/stars";
import { StatusTag } from "@/components/ui/status-tag";
import { ApiError, type Place } from "@/lib/api/client";
import { useCrmMembership } from "@/lib/api/crm";
import { usePlace } from "@/lib/api/queries";
import { CRM, findPlaceHref } from "@/lib/routes";

// MapLibre needs the DOM and WebGL, so the preview renders in the browser only.
const StaticMap = dynamic(() => import("./static-map"), { ssr: false });

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = `lead-${title.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <section aria-labelledby={id} className="overflow-hidden rounded-lg border border-border bg-surface">
      <h2 id={id} className="border-b border-border px-6 py-3 text-sm font-semibold text-fg">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Rating, trade and city; each dot stays with the item before it, so a wrap never starts a line with one. */
export function PlaceFacts({ place }: { place: Place }) {
  const words = [categoryLabel(place.category), place.city].filter(Boolean);
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-fg-3">
      <span className="inline-flex items-center gap-1.5">
        <Stars rating={place.rating} reviews={place.review_count} /> ·
      </span>
      {words.map((word, index) => (
        <span key={word} className="whitespace-nowrap">
          {word}
          {index < words.length - 1 && " ·"}
        </span>
      ))}
    </p>
  );
}

function Header({ place }: { place: Place }) {
  const { add, remove } = useCrmMembership();
  const router = useRouter();
  const inCrm = Boolean(place.crm_added_at);
  return (
    <header className="flex flex-wrap items-start gap-x-4 gap-y-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-fg">{place.name}</h1>
          {inCrm && <StatusTag stage={place.status} />}
        </div>
        <PlaceFacts place={place} />
        <PresenceLabel presence={place.presence} className="mt-1" />
      </div>
      <div className="flex items-center gap-2">
        <Link href={findPlaceHref(place.id)} className={buttonClasses("secondary", "sm")}>
          <MapPinned aria-hidden="true" />
          Open on map
        </Link>
        {inCrm ? (
          <Menu>
            <MenuTrigger asChild>
              <IconButton label="More actions" icon={Ellipsis} />
            </MenuTrigger>
            <MenuContent align="end">
              <MenuItem
                icon={UserMinus}
                onSelect={() => void remove(place.id).then((done) => done && router.push(CRM.leads))}
              >
                Take out of the CRM
              </MenuItem>
            </MenuContent>
          </Menu>
        ) : (
          <Button size="sm" variant="primary" icon={UserPlus} onClick={() => void add([place.id])}>
            Add to CRM
          </Button>
        )}
      </div>
    </header>
  );
}

function LeadSkeleton() {
  return (
    <div role="status" aria-label="Loading the lead" className="grid gap-3">
      <Skeleton className="h-7 w-2/5" />
      <Skeleton className="h-4 w-1/4" />
      <Skeleton className="mt-4 h-64 w-full" />
    </div>
  );
}

/**
 * One lead, whole: who it is and how to reach them, why it is a lead, the stage, note and
 * follow-up, the pitch, a map preview with a way back to Find, and everything that happened.
 */
export function LeadPage({ id }: { id: number }) {
  const detail = usePlace(id);
  const place = detail.data;

  const body = () => {
    if (detail.isPending) return <LeadSkeleton />;
    if (detail.isError)
      return detail.error instanceof ApiError && detail.error.status === 404 ? (
        <EmptyState icon={MapPinned} title="This lead does not exist" description="The link may be old.">
          <Link href={CRM.leads} className={buttonClasses("secondary", "sm")}>
            All leads
          </Link>
        </EmptyState>
      ) : (
        <ErrorState
          title="Could not open this lead"
          fix={detail.error.message}
          onRetry={() => void detail.refetch()}
          retrying={detail.isFetching}
        />
      );
    if (!place) return null;
    return (
      <>
        <Header place={place} />
        {!place.crm_added_at && (
          <p className="mt-4 rounded-lg border border-border bg-surface px-4 py-3 text-sm text-fg-2">
            This place is not in your CRM. Add it to track its stage, notes and follow-ups.
          </p>
        )}
        <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)] lg:items-start">
          <div className="grid gap-4">
            <Section title="Contact and lead">
              <PlaceOverview
                place={place}
                save={
                  <ListPicker placeIds={[place.id]} align="center">
                    <CircleAction label="Lists" icon={Bookmark} />
                  </ListPicker>
                }
              />
            </Section>
            <Section title="Pitch">
              <PitchTab place={place} />
            </Section>
          </div>
          <div className="grid gap-4">
            <div className="overflow-hidden rounded-lg border border-border bg-surface [&>section]:border-b-0">
              <PipelineSection key={place.id} place={place} />
            </div>
            {place.lat !== null && place.lng !== null && (
              <Section title="Location">
                <div className="h-44 bg-surface-3">
                  <StaticMap lat={place.lat} lng={place.lng} name={place.name} />
                </div>
                <div className="px-6 py-3">
                  <Link
                    href={findPlaceHref(place.id)}
                    className={cx(
                      "inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-action no-underline hover:underline",
                      focusRing,
                    )}
                  >
                    <MapPinned aria-hidden="true" className="size-4" />
                    Open on map
                  </Link>
                </div>
              </Section>
            )}
            <Section title="Activity">
              <ActivityTab placeId={place.id} />
            </Section>
          </div>
        </div>
      </>
    );
  };

  return (
    <div className="h-full overflow-y-auto bg-surface-2">
      <div className="mx-auto w-full max-w-6xl px-4 py-4 md:px-6 md:py-6">
        <Link
          href={CRM.leads}
          className={cx(
            "mb-3 inline-flex items-center gap-1 rounded-sm text-sm text-action no-underline",
            focusRing,
          )}
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Leads
        </Link>
        {body()}
      </div>
    </div>
  );
}
