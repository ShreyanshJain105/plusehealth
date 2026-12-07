import * as React from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected interface error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[PulseHealth ErrorBoundary]', error, info.componentStack);
  }

  handleReset = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="bg-background flex min-h-screen items-center justify-center p-6">
        <Card className="w-full max-w-md border-destructive/30">
          <CardHeader>
            <div className="bg-destructive/10 text-destructive mb-2 flex size-11 items-center justify-center rounded-full">
              <AlertTriangle className="size-5" />
            </div>
            <CardTitle>Something went wrong in this view</CardTitle>
            <CardDescription>
              The clinical workspace encountered an unexpected rendering state. Your session and
              saved records remain unaffected.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="bg-muted text-muted-foreground rounded-lg border p-3 font-mono text-xs break-words">
              {this.state.errorMessage}
            </div>
          </CardContent>
          <CardFooter className="flex flex-wrap gap-2">
            <Button onClick={this.handleReset}>
              <RotateCcw className="size-4" />
              Try again
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                this.handleReset();
                window.location.assign('/');
              }}
            >
              <Home className="size-4" />
              Return home
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }
}
