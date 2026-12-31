import type * as React from 'react';
import { Tooltip } from '@base-ui/react/tooltip';

// `props: any` will error
<Tooltip.Trigger render={(props) => <button type="button" {...props} />} />;
<Tooltip.Trigger render={(props) => <input {...props} />} />;

const tooltipHandle = Tooltip.createHandle();
() => tooltipHandle.open('id');
// @ts-expect-error Anchored popups require a non-null trigger id.
() => tooltipHandle.open(null);
