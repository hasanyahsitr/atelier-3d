import { Component, type ErrorInfo, type ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';

interface Props {
  children: ReactNode;
  title: string;
  hint: string;
  retryLabel: string;
}

interface State {
  hasError: boolean;
}

export class ViewerErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error handled gracefully by retry UI
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="usd-pending-pane" role="alert">
          <TriangleAlert size={28} aria-hidden="true" />
          <h3>{this.props.title}</h3>
          <p>{this.props.hint}</p>
          <button
            type="button"
            className="btn-primary"
            onClick={() => this.setState({ hasError: false })}
          >
            {this.props.retryLabel}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
