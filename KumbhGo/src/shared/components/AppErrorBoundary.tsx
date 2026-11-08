import * as Sentry from '@sentry/react-native';
import React, {Component, type ErrorInfo, type ReactNode} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

type Props = {children: ReactNode};
type State = {failed: boolean};

export class AppErrorBoundary extends Component<Props, State> {
  state: State = {failed: false};

  static getDerivedStateFromError(): State {
    return {failed: true};
  }

  componentDidCatch(_error: Error, info: ErrorInfo) {
    const report = new Error('Visitor application render failed.');
    Sentry.withScope(scope => {
      scope.setTag('failure', 'render');
      scope.setExtra('component_stack_available', Boolean(info.componentStack));
      Sentry.captureException(report);
    });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View accessibilityRole="alert" style={styles.page}>
        <Text style={styles.title}>KumbhGo needs a moment</Text>
        <Text style={styles.body}>
          This screen could not be displayed. Your account and saved information are safe.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => this.setState({failed: false})}
          style={styles.button}
        >
          <Text style={styles.buttonText}>Try again</Text>
        </Pressable>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    justifyContent: 'center',
    padding: 28,
    backgroundColor: '#FFF8EF',
  },
  title: {fontSize: 24, fontWeight: '700', color: '#2E1D14', marginBottom: 10},
  body: {fontSize: 16, lineHeight: 24, color: '#6E5547', marginBottom: 22},
  button: {alignSelf: 'flex-start', borderRadius: 14, backgroundColor: '#D85A1A', paddingHorizontal: 22, paddingVertical: 13},
  buttonText: {fontSize: 16, fontWeight: '700', color: '#FFFFFF'},
});
