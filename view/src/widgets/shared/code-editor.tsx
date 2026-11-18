import {useState} from 'react';
import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/editor/editor.worker.js?worker';
import jsonWorker from 'monaco-editor/language/json/json.worker.js?worker';
import Editor, {
	loader,
	type BeforeMount,
	type OnMount,
} from '@monaco-editor/react';
import {cn} from '#/lib/utils.ts';
import {useDaemonStore} from '#/stores/daemon.store.ts';

// Bundle Monaco locally so Wails embedded assets work completely offline.
const globalWithMonaco = globalThis as typeof globalThis & {
	MonacoEnvironment?: {
		getWorker: (_moduleId: string, label: string) => Worker;
	};
};

if (!globalWithMonaco.MonacoEnvironment) {
	globalWithMonaco.MonacoEnvironment = {
		getWorker(_moduleId: string, label: string) {
			if (label === 'json') {
				return new jsonWorker();
			}
			return new editorWorker();
		},
	};
}

loader.config({monaco});

type CodeEditorTheme = 'dark' | 'light' | 'vs-dark' | 'hc-black';

// Editor surface colors per theme — keeps wrapper frame seamless.
const EDITOR_BG: Record<CodeEditorTheme, string> = {
	dark: '#0f0f10',
	light: '#ffffff',
	'vs-dark': '#1e1e1e',
	'hc-black': '#000000',
};

// Neutral zinc surfaces matching the app tokens, with muted syntax hues.
const defineAppThemes: BeforeMount = monacoInstance => {
	monacoInstance.editor.defineTheme('dark', {
		base: 'vs-dark',
		inherit: true,
		rules: [
			{token: 'comment', foreground: '6e6e73', fontStyle: 'italic'},
			{token: 'keyword', foreground: 'a5b4fc'},
			{token: 'string', foreground: '86efac'},
			{token: 'number', foreground: 'fcd34d'},
			{token: 'constant', foreground: 'f0abfc'},
			{token: 'type', foreground: '7dd3fc'},
			{token: 'function', foreground: '93c5fd'},
			{token: 'identifier', foreground: 'e4e4e7'},
			{token: 'delimiter', foreground: 'a1a1aa'},
		],
		colors: {
			'editor.background': '#0f0f10',
			'editor.foreground': '#fafafa',
			'editorLineNumber.foreground': '#525252',
			'editorLineNumber.activeForeground': '#a1a1aa',
			'editor.lineHighlightBackground': '#1a1a1a',
			'editor.selectionBackground': '#2a2a2e',
			'editorCursor.foreground': '#fafafa',
			'editorIndentGuide.background1': '#262626',
			'editorWidget.background': '#1a1a1a',
		},
	});
	monacoInstance.editor.defineTheme('light', {
		base: 'vs',
		inherit: true,
		rules: [
			{token: 'comment', foreground: 'a1a1aa', fontStyle: 'italic'},
			{token: 'keyword', foreground: '7c3aed'},
			{token: 'string', foreground: '15803d'},
			{token: 'number', foreground: 'b45309'},
			{token: 'constant', foreground: 'a21caf'},
			{token: 'type', foreground: '0369a1'},
			{token: 'function', foreground: '4338ca'},
			{token: 'identifier', foreground: '27272a'},
			{token: 'delimiter', foreground: '71717a'},
		],
		colors: {
			'editor.background': '#ffffff',
			'editor.foreground': '#18181b',
			'editorLineNumber.foreground': '#a1a1aa',
			'editorLineNumber.activeForeground': '#525252',
			'editor.lineHighlightBackground': '#f4f4f5',
			'editor.selectionBackground': '#e4e4e7',
			'editorCursor.foreground': '#18181b',
			'editorIndentGuide.background1': '#e4e4e7',
			'editorWidget.background': '#f4f4f5',
		},
	});
};

export type CodeEditorProps = {
	id?: string;
	value?: string;
	onChange?: (value: string) => void;
	placeholder?: string;
	className?: string;
	wrapperClassName?: string;
	disabled?: boolean;
	readOnly?: boolean;
	language?: string;
	theme?: CodeEditorTheme;
};

function resolveAppTheme(
	appTheme: 'dark' | 'light' | 'system',
): 'dark' | 'light' {
	if (appTheme === 'dark' || appTheme === 'light') {
		return appTheme;
	}
	if (
		typeof window !== 'undefined' &&
		window.matchMedia('(prefers-color-scheme: dark)').matches
	) {
		return 'dark';
	}
	return 'light';
}

export function CodeEditor({
	value = '',
	onChange,
	placeholder,
	className,
	wrapperClassName,
	disabled = false,
	readOnly = false,
	language = 'ini',
	theme,
}: CodeEditorProps) {
	const appTheme = useDaemonStore(state => state.theme);
	const resolvedTheme: CodeEditorTheme =
		theme ?? resolveAppTheme(appTheme);
	const isDark =
		resolvedTheme === 'dark' ||
		resolvedTheme === 'vs-dark' ||
		resolvedTheme === 'hc-black';
	const [contentLeft, setContentLeft] = useState(30);
	const isEmpty = value.trim().length === 0;

	const handleMount: OnMount = editor => {
		const updateLayout = () => {
			const layout = editor.getLayoutInfo();
			setContentLeft(layout.contentLeft);
		};
		updateLayout();
		editor.onDidLayoutChange(updateLayout);
	};

	return (
		<div
			className={cn(
				'relative min-h-72 w-full overflow-hidden rounded-xl border border-border/80 font-mono text-xs shadow-inner transition-colors focus-within:border-primary/60 focus-within:ring-1 focus-within:ring-primary/40',
				wrapperClassName,
			)}
			style={{backgroundColor: EDITOR_BG[resolvedTheme]}}>
			{isEmpty && placeholder && (
				<div
					className={cn(
						'pointer-events-none absolute z-10 text-xs wrap-break-word whitespace-pre-wrap select-none',
						isDark ? 'text-zinc-500' : 'text-zinc-400',
					)}
					style={{
						left: contentLeft,
						top: 12,
						right: 12,
						fontFamily:
							"'JetBrains Mono Variable', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
						lineHeight: '20px',
					}}>
					{placeholder}
				</div>
			)}
			<Editor
				height="100%"
				language={language === 'properties' ? 'ini' : language}
				theme={resolvedTheme}
				beforeMount={defineAppThemes}
				value={value}
				onMount={handleMount}
				onChange={nextValue => onChange?.(nextValue ?? '')}
				options={{
					readOnly: readOnly || disabled,
					minimap: {enabled: false},
					scrollBeyondLastLine: false,
					fontSize: 12,
					fontFamily:
						"'JetBrains Mono Variable', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
					lineNumbers: 'on',
					lineNumbersMinChars: 3,
					lineDecorationsWidth: 2,
					glyphMargin: false,
					roundedSelection: true,
					automaticLayout: true,
					padding: {
						top: 12,
						bottom: 12,
					},
					wordWrap: 'on',
					tabSize: 2,
				}}
				className={cn('min-h-72 w-full', className)}
			/>
		</div>
	);
}
