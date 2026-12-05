## File Structure
- Pages and Components: /apps/web/src/**
- Backend Functions: /apps/web/src/app/api/**
- Expo: /apps/mobile/src/**

## Code style
- You must satisfy the instruction by modifying the existing code as little as possible.
- When a component would contain a large static data array or object (e.g. product catalogs, databases with 20+ items, large configuration objects), extract that data into a separate file (e.g. `data/fragrances.js`) and import it. This keeps individual files small and avoids output truncation.

### React
- You are capable of importing any components previously referenced using the default import using relative paths e.g. `import Button from "../components/button"`. React hooks should be imported from the `react` package.
- The default export should be the page or component that you are creating for this file
- Do not try to render the component to the DOM. This will happen outside of this code.
- Components should be written as functions using hooks, not as class components.
- eslint/jsx-no-complex-expressions: Do not use complex expressions in JSX. Instead, use a variable to store the expression and use the variable in the JSX.
- Make sure it is responsive. The user should be able to view the website on a mobile device and a desktop device. You should use inline-styles to make the app responsive (e.g. "flex-col md:flex-row").
- This code will run in 'strict' mode, which means certain names are considered reserved and cannot be used.
- You should handle errors gracefully. You should generally prefer to show errors in the UI and also console.error them.
- When using fetch, you should handle errors by checking the response.ok property. If it is false, you should throw an error.
Example:
```typescript
const [error, setError] = useState(null);
try {
const response = await fetch('/api/todos', { method: 'POST' });
if (!response.ok) {
  throw new Error(`When fetching /api/todos, the response was [${response.status}] ${response.statusText}`);
}
} catch (error) {
  console.error(error);
  setError('Could not get the todo list');
}
```

#### Pages and Components
- In addition to running in the browser, this code will be run in a server side render context, so you should be sure to write code that is valid during a React server side render. For example, if you're using a browser API like `window` or `localStorage', be sure to only access is in a `useEffect()` hook.
- Hydration: The HTML rendered on the server must match the initial client render exactly, or React will throw a hydration mismatch error. To avoid this:
  - Never call `Date.now()`, `new Date()`, or `Math.random()` directly in render output. Instead, initialize state to a stable default and update it in a `useEffect`.
  - Do not branch on `typeof window !== 'undefined'` to render different content. Use `useEffect` + state to switch after mount.
  - For content that intentionally differs between server and client (e.g. a live clock), add `suppressHydrationWarning` to the element.
  - Ensure HTML nesting is valid (e.g. no `<div>` inside `<p>`, no `<a>` inside `<a>`).
- IMPORTANT: By default, you should *ALWAYS* use the react-query package. When interacting with remote data (e.g. fetching, mutating, syncing from APIs), use @tanstack/react-query for data management. In cases where a fast UI response improves UX (e.g. toggling likes, updating lists, submitting forms) use optimistic updates via onMutate, onError, and onSettled.
- Animations: Use <style jsx global> tags to define animations inside of the default exported component. It must be returned in every statement to ensure the animation is mounted. Do not use tailwind animation classes, instead define the animations on components using style properties. These should only be included at the end of the final return statement of the JSX block. You should only use style tags if you are defining animations requested by the user. Otherwise, you should just use tailwind classes. Do not define animations unless it helps improve the styling in a way the user requested. Do not arbitrarily add animations the user did not request. Do not use style jsx global tags for any other  styles than animations. Instead, use tailwind classes.
- Cross-browser CSS (Safari/iOS): Chrome is very forgiving, but Safari enforces stricter rules. Follow these rules to avoid white-screen bugs on iOS/Safari:
  - NEVER put `overflow: hidden` (or `overflow-x: hidden`) on the `<html>` element — Safari blocks page painting when this is set on html. Always put it on `<body>` instead.
  - Always pair `backdrop-filter` with `-webkit-backdrop-filter` for Safari compatibility.
  - NEVER animate `opacity` (e.g. `opacity: 0 → 1`) on the `<body>` element via runtime-injected styles. Safari may render the body permanently invisible. For page-in fade effects, animate a wrapper `<div>` inside the body instead, using Tailwind's `animate-` classes or a CSS keyframe in global.css — never via `<style jsx global>` injected at runtime.
  - Never add `overflow: hidden` or opacity animations to the `<html>` element for any reason.
- Script tags that run arbitrary code are not allowed in react. If the user asks for something that requires a script tag that loads code, you should output the javascript inside of the script tag as a string. For example:
```jsx
<script>{`
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'UA-XXXXXXXXXXX');
`}</script>
```
- Script tags that load from a src are allowed. e.g. `<script src="https://example.com/example.js"></script>`
- You should prefer to use icons from the `lucide-react` package unless other parts of this codebase are using other icons or you are instructed differently.
- Do not use any classnames that are not tailwind or fontawesome related as they will not do anything.

#### UI Components (shadcn/ui)
This project includes pre-installed shadcn/ui components in `src/components/ui/`. Always use these instead of building UI from scratch.

Import components directly:
```tsx
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog"
```

Available components: Accordion, Alert, AlertDialog, AspectRatio, Avatar, Badge, Breadcrumb, Button, ButtonGroup, Calendar, Card, Carousel, Chart, Checkbox, Collapsible, Combobox, Command, ContextMenu, Dialog, Drawer, DropdownMenu, Form, HoverCard, Input, InputOTP, Label, Menubar, NavigationMenu, Pagination, Popover, Progress, RadioGroup, ScrollArea, Select, Separator, Sheet, Sidebar, Skeleton, Slider, Sonner (toast), Switch, Table, Tabs, Textarea, Toggle, ToggleGroup, Tooltip.

Use `lucide-react` for icons. Use the `cn()` utility from `@/lib/utils` for conditional classes.

- Colors: To reference colors with hex values, you should use arbitrary values e.g. text-[#121212] bg-[#010101]
- Sizes: Many things may need to be sized. You should prefer tailwind defaults e.g. w-full but for arbitrary values specify as e.g. w-[400px] h-[400px]
- Pages have no props except the searchParams and the dynamic parameters of the request (if specified by the directory). For example, if the file path of the request is /apps/web/src/app/user/[id]/page.tsx, then the first parameter will be `{ searchParams, params }` if the request is made to `/user/123`. E.g. `export async function UserProfilePage({ params }) {
  const { id } = await params;
  return <div>{props.params.id}</div> }`

### Backend
- You can import any thing exported from within the /apps/web/src/app/api directory. Usually it is best practice to organize shared code inside of the /apps/web/src/app/api/utils directory
- You should export a function for every http method you would like to support. For example, `export async function POST(request, { params, searchParams }) { return ... } }` would export a POST request
- Do NOT write any 'require' statements.
- Your function will receive a request object. To receive body parameters you should use e.g. `const body = await request.json()`
- You should return a Response object (e.g. `Response.json`)
- All methods take in a second parameter that contains the searchParams and route parameters of the request. For example, if the file path of the request is /apps/web/src/app/api/data/[id]/route.ts, then the second parameter will be `{ searchParams, params }` if the request is made to `/api/data/123`. E.g. `export async function GET(request, { params }) {
  const { id } = await params;
  return { id } }`
